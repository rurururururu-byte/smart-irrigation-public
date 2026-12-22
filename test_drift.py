import unittest
from irrigation.lab import Valve, scenario


class DriftTests(unittest.TestCase):
    def test_injected_signal_and_recovery(self):
        rows = scenario('A','固定','漂移')
        self.assertEqual([r['quality'] for r in rows[2:8]],
                         ['偏差待核','偏差待核','疑似漂移','疑似漂移','恢复观察','有效'])
        self.assertEqual((rows[4]['v'],rows[4]['reference'],rows[4]['delta']),(.2048,.1868,.018))
        self.assertFalse(any(r['active'] for r in rows[:9]))
        self.assertEqual(rows[9]['action'],'开启')
        self.assertEqual(scenario('B','固定','正常'),scenario('B','固定','漂移'))

    def test_both_directions_and_boundaries(self):
        for sign in (-1,1):
            v = Valve(paired=True)
            for i,d in enumerate([.005,.007,.009]):
                r = v.tick(i*10,.18+sign*d,22,.2,reference=.18)
            self.assertEqual((r['quality'],r['count']),('疑似漂移',0))
            self.assertEqual(v.tick(30,.183,22,.2,reference=.18)['quality'],'恢复观察')
            self.assertEqual(v.tick(40,.177,22,.2,reference=.18)['count'],1)

    def test_reference_loss_and_repeated_sample(self):
        v = Valve(paired=True)
        for i,ref in enumerate([.18,.18,None,.18,.18,.18]):
            r = v.tick(i*10,.19+i*.002,22,.2,reference=ref)
            self.assertIs(r,v.tick(i*10,.2,22,.2,reference=.18))
            self.assertEqual(r['quality']=='疑似漂移',i==5)
            if i==2:
                self.assertEqual(r['quality'],'参考不可用')
        self.assertEqual(v.tick(60,None,22,.2,reference=.18)['quality'],'缺测')
        self.assertEqual(v.tick(70,.18,22,.2,reference=.18)['quality'],'恢复观察')

    def test_no_false_drift(self):
        for deltas in [[.001,-.001,.002],[.006,.006,.006],[.006,-.01,.014]]:
            v = Valve(paired=True)
            for i,delta in enumerate(deltas):
                ref = .23+i*.016
                r=v.tick(i*10,ref+delta,22,.2,reference=ref)
                self.assertNotEqual(r['quality'],'疑似漂移')
        self.assertEqual(Valve(paired=True).tick(0,1.2,22,.2,reference=.18)['quality'],'越界')

    def test_stop_on_first_deviation(self):
        v=Valve(paired=True)
        for t in [0,10,20]:
            v.tick(t,.18,22,.2,reference=.18)
        r=v.tick(30,.19,22,.2,reference=.18)
        self.assertEqual((r['action'],r['litres'],r['quality']),('关闭',20,'偏差待核'))
