import unittest
from unittest.mock import patch
from fastapi import HTTPException
from irrigation import watering as w


class Watering(unittest.TestCase):
    def test_daily_once(self):
        b=w.fresh()
        t=1800000000
        b['settings'].update(daily=True,at=w.datetime.fromtimestamp(t,w.TZ).strftime('%H:%M'))
        w.tick(b,t)
        self.assertEqual(b['run']['end'],t+300)
        w.tick(b,t+301)
        self.assertIsNone(b['run'])
        w.tick(b,t+86400)
        self.assertIsNotNone(b['run'])

    def test_high(self):
        b=w.fresh()
        b['settings']['auto']=True
        w.tick(b,10000)
        self.assertTrue(b['run'])
        b['settings']['moisture']=35
        w.tick(b,10010)
        self.assertFalse(b['run'])
        b['settings']['moisture']=12
        w.tick(b,10030)
        self.assertFalse(b['run'])

    def test_locked(self):
        with patch.object(w,'check'):
            with self.assertRaises(HTTPException) as e:
                w.dispatch(w.ZONES[0],w.Start(reason='test',durationSec=1),None)
            self.assertEqual(e.exception.status_code,403)
        with self.assertRaises(ValueError):
            w.Start(reason='test',durationSec=1801)

    def test_transport(self):
        from irrigation.valve_gateway import ValveGateway
        with patch('http.client.HTTPSConnection') as connect:
            conn=connect.return_value
            response=conn.getresponse.return_value
            response.status=200
            response.read.return_value=b'{"code":0,"data":{"accepted":true,"confirmed":false,"requestId":"1"}}'
            gateway=ValveGateway('test.invalid','A','test')
            self.assertFalse(gateway.start_timed(30,'test','key')['data']['confirmed'])
            self.assertIn('/A/start',conn.request.call_args.args[1])
            gateway.stop('stop','second')
            self.assertIn('/A/stop',conn.request.call_args.args[1])

    def test_weather_stage_feedback(self):
        b=w.fresh()
        s=b['settings']
        s.update(adaptive=True,moisture=19,auto=True)
        self.assertEqual(w.plan(b)['reason'],'次日预计缺水')
        s['rain']=20
        self.assertEqual(w.plan(b)['seconds'],0)
        s.update(stage='开花期',rain=0)
        self.assertEqual(w.plan(b)['low'],20)
        w.tick(b,10000)
        w.tick(b,10400)
        self.assertGreater(s['moisture'],19)
