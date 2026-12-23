import json
import unittest
from unittest.mock import Mock
from urllib.parse import parse_qs,urlsplit
from fastapi import HTTPException
from irrigation.inspection import describe

class ReadOnly(unittest.TestCase):
    def test_shared(self):
        read=Mock(return_value={'params':{'switches':[{'outlet':0,'switch':'off'}],'power':0,'apikey':'private'}})
        info=dict(name='示例探头',online=True,deviceid='private',params={'switches':[],'power':1,'ssid':'private'})
        result=describe(info,read)
        read.assert_called_once()
        url=urlsplit(read.call_args.args[0])
        self.assertEqual(url.path,'/v2/device/thing/status')
        self.assertEqual(parse_qs(url.query)['params'],['switches|power'])
        self.assertNotIn('private',json.dumps(result))
        self.assertEqual(result['values'],{'通道 1':'关','功率 (power)':'0'})
    def test_camera_offline(self):
        read=Mock()
        for name,online in [('模拟摄像头',True),('示例探头',False),('其他',True)]:
            d=describe(dict(name=name,online=online,deviceid='private',params={'switch':'on'}),read)
            if '摄像' in name:self.assertFalse(d['values'])
            if not online:self.assertIn('离线',d['source'])
        read.assert_not_called()
    def test_error(self):
        d=describe(dict(name='示例探头',online=True,deviceid='private',params={'switch':'off'}),Mock(side_effect=HTTPException(502,'private')))
        self.assertNotIn('private',json.dumps(d))
        self.assertIn('快照',d['source'])
