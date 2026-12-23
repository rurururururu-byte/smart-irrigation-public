import asyncio
import tempfile
from pathlib import Path
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock
from urllib.parse import parse_qs, urlsplit
from irrigation import ewelink as ew


class CloudTest(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        cache=patch.object(ew.auth_cache,'FILE',Path(folder.name)/'test.enc')
        cache.start()
        self.addCleanup(cache.stop)

    @patch.object(ew, 'call')
    def test_flow(self, call):
        self.addCleanup(ew.session.clear)
        self.addCleanup(ew.pending.clear)
        request = SimpleNamespace(json=AsyncMock(return_value={'app':'test','secret':'dummy'}),cookies={})
        response = asyncio.run(ew.login(request))
        params = parse_qs(urlsplit(json.loads(response.body)['url']).query)
        state = params['state'][0]
        self.assertEqual(params['redirectUrl'],[ew.CALLBACK])
        ew.callback(request,state,'cn','fake')
        call.assert_not_called()
        request.cookies['ew_flow']=ew.pending[state][0]
        call.side_effect=[{'at':'a','rt':'r','expire':10},{'at':'b','rt':'s'},
                          {'thingList':[{'itemType':2,'itemData':{'name':'阀','online':False,'apikey':'private','deviceid':'1'}}]}, {'familyList':[]}]
        ew.callback(request,state,'cn','fake')
        self.assertEqual(call.call_args_list[0].args[2], dict(redirectUrl=ew.CALLBACK, code='fake', grantType='authorization_code'))
        self.assertNotIn(state,ew.pending)
        request.cookies['ew_sid']=ew.session['sid']
        self.assertEqual(ew.devices(request)['rows'],[{'name':'阀','online':False,'kind':'共享'}])
        self.assertEqual(call.call_args_list[1].args[1],'/v2/user/refresh')
        ew.logout(request)
        self.assertFalse(ew.session)

    @patch.object(ew.time, 'sleep')
    @patch.object(ew, 'call')
    def test_cursor(self, call, sleep):
        call.side_effect=[dict(total=2,thingList=[dict(index=-4)]),dict(total=2,thingList=[dict(index=9)])]
        self.assertEqual(len(ew.list_things({},'test')),2)
        self.assertNotIn('beginIndex',call.call_args_list[0].args[1])
        self.assertIn('beginIndex=-4',call.call_args.args[1])
        self.assertIn('familyid=test',call.call_args.args[1])

    @patch.object(ew,'call')
    def test_remember(self,call):
        self.addCleanup(ew.session.clear)
        self.addCleanup(ew.pending.clear)
        req=SimpleNamespace(json=AsyncMock(return_value=dict(app='test',secret='sample-secret',remember=True)),cookies={})
        asyncio.run(ew.login(req))
        state=next(iter(ew.pending))
        req.cookies['ew_flow']=ew.pending[state][0]
        call.return_value=dict(at='fake-access',rt='fake-refresh',expire=10)
        response=ew.callback(req,state,'cn','fake')
        self.assertTrue(any('Max-Age=7776000' in v and 'HttpOnly' in v for v in response.headers.getlist('set-cookie')))
        f=ew.auth_cache.FILE
        self.assertEqual(f.stat().st_mode&0o777,0o600)
        self.assertNotIn(b'sample-secret',f.read_bytes())
        sid=ew.session['sid']
        ew.session.clear()
        wrong=SimpleNamespace(cookies={'ew_sid':ew.auth_cache.Fernet.generate_key().decode()})
        with self.assertRaises(ew.HTTPException):
            ew.authorize(wrong)
        ew.logout(wrong)
        self.assertTrue(f.exists())
        req.cookies['ew_sid']=sid
        call.return_value=dict(at='new-access',rt='new-refresh')
        ew.authorize(req)
        self.assertEqual(call.call_count,2)
        ew.session.clear()
        ew.authorize(req)
        self.assertEqual(ew.session['rt'],'new-refresh')
        self.assertEqual(call.call_count,2)
        ew.session.clear()
        ew.logout(req)
        self.assertFalse(f.exists())
        with self.assertRaises(ew.HTTPException):
            ew.authorize(req)

    def test_expired_or_corrupt(self):
        sid=ew.auth_cache.Fernet.generate_key().decode()
        ew.auth_cache.save(dict(app='demo',secret='example',at='a',rt='b',expiry=10,region='cn',until=1,sid=sid))
        self.assertFalse(ew.auth_cache.restore(sid))
        self.assertFalse(ew.auth_cache.FILE.exists())
        ew.auth_cache.FILE.write_bytes(b'bad cache')
        self.assertFalse(ew.auth_cache.restore(sid))
