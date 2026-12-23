import unittest
from irrigation import watering as w
from irrigation.crop_demo import profile, START

class Demo(unittest.TestCase):
    def test_clock(self):
        self.assertEqual(len(profile()),144)
        for zone in START:
            b=dict(w.fresh(),plot=zone)
            for i in range(130):
                w.tick(b,1800000000+i)
            self.assertEqual(len(b['samples']),120)
            self.assertGreater(len({s['soil.moisture'] for t,s in b['samples']}),1)
            w.begin(b,1800000130,10,'test')
            w.tick(b,1800000135)
            self.assertGreater(b['samples'][-1][1]['soil.moisture'],b['run']['before'])
            w.tick(b,1800000140)
            self.assertIsNone(b['run'])
            self.assertEqual(b['samples'][-1][1]['soil.moisture'],b['settings']['moisture'])
