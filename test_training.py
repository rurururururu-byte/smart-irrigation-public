import json
import unittest
from irrigation.train import daily, fit, ROOT, SPLIT


class TrainingTest(unittest.TestCase):
    def test_reproduce(self):
        data = daily()
        results = [fit(data,z) for z in 'ABC']
        self.assertEqual(results,json.loads((ROOT/'static/training.json').read_text()))
        for result in results:
            self.assertEqual(len(result['rows']),21)
            self.assertEqual(result['rows'][0]['day'],SPLIT)

    def test_train_only(self):
        data = daily()
        changed = {k:v+1 if k[1].isoformat()>=SPLIT else v for k,v in data.items()}
        for zone in 'ABC':
            a,b = fit(data,zone),fit(changed,zone)
            for key in ('slope','intercept','threshold'):
                self.assertEqual(a[key],b[key])
            self.assertEqual(a['rows'][0]['predicted'],b['rows'][0]['predicted'])
