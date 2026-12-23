import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from irrigation import ewelink as ew
from irrigation.activity import timers,history

class Activity(unittest.TestCase):
    def test_empty(self):
        self.assertNotEqual(timers(None),timers([]))
        self.assertIn('未返回',history([])[0])
        self.assertIn('未知',history([{'request':'private'}])[0])

    def test_switch(self):
        req=SimpleNamespace(cookies={'ew_sid':'test'})
        switch=dict(deviceid='private',online=False,extra={'uiid':138},params={'timers':[{'type':'repeat','enabled':True,'at':'18 16 * * *','do':{'switch':'on'}}]})
        camera=dict(deviceid='camera',name='示例探头',online=True,extra={'uiid':260})
        rows=[dict(itemType=2,itemData=d) for d in (switch,camera)]
        with patch.dict(ew.session,dict(sid='test',region='cn',expiry=1e11),clear=True),patch.object(ew,'call') as call:
            call.side_effect=[{'thingList':rows},{'familyList':[]},{'histories':[{'opsAccount':'private','opsTime':1798000000000,'request':json.dumps({'params':{'switches':[{'outlet':0,'switch':'off'}]}})}]}]
            a,b=ew.devices(req)['rows']
            self.assertNotIn('ref',b)
            self.assertIn('已启用',a['schedules'][0])
            with self.assertRaises(ew.HTTPException):ew.switch_history(req,{'ref':'camera'})
            result=ew.switch_history(req,{'ref':a['ref']}).body.decode()
            self.assertIn('通道 1 关闭',result)
            self.assertNotIn('private',result+json.dumps(a))
            self.assertEqual(call.call_args.args[1:],('/v2/device/history?deviceid=private&num=30',))

    def test_denied(self):
        with patch.dict(ew.session,{},clear=True),patch.object(ew,'call') as call:
            with self.assertRaises(ew.HTTPException) as err:ew.switch_history(SimpleNamespace(cookies={}),{})
            self.assertEqual(err.exception.status_code,401)
            call.assert_not_called()

    def test_numeric_enabled(self):
        for value,expected in [(1,'已启用'),(0,'已停用'),(None,'启用状态未知'),(2,'启用状态未知')]:
            self.assertIn(expected,timers([{'enabled':value}])[0])

    def test_changes_and_stable_ref(self):
        req=SimpleNamespace(cookies={'ew_sid':'test'})
        def snapshot(online,timers):
            return {'thingList':[{'itemType':2,'itemData':dict(name='测试',deviceid='private',online=online,uiid=138,params={'timers':timers})}]}
        plans=[{'enabled':1,'type':'repeat','at':'18 16 * * *','do':{'switch':'on'}}]
        with patch.dict(ew.session,dict(sid='test',region='cn',expiry=1e11),clear=True),patch.object(ew,'call') as call:
            call.side_effect=[v for x in [snapshot(False,plans),snapshot(None,None),snapshot(True,[]),snapshot(True,[]),{'thingList':[]}] for v in (x,{'familyList':[]})]
            a,b,c,d,e=[ew.devices(req) for _ in range(5)]
            self.assertEqual(a['rows'][0]['ref'],d['rows'][0]['ref'])
            self.assertEqual(b['changes'],[])
            self.assertEqual([x['kind'] for x in c['changes']],['定时计划','在线状态'])
            self.assertEqual(c['changes'],d['changes'])
            self.assertNotIn('private',json.dumps(c))
            self.assertFalse(ew.session['targets'])
