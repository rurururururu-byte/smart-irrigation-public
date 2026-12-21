import asyncio
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock
from urllib.parse import parse_qs, urlsplit
from irrigation import ewelink as ew


class CloudTest(unittest.TestCase):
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
