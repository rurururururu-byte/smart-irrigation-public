from datetime import timedelta
import json
import unittest
from irrigation.forecast import ROOT, daily, temperatures, samples, predict, run, SPLIT


class ForecastTest(unittest.TestCase):
    def test_metrics(self):
        stored = json.loads((ROOT/'static/forecast.json').read_text())
        for result, old in zip(run(),stored):
            self.assertEqual(result['selected'],old['selected'])
            self.assertEqual(result['valid'],21)
            self.assertEqual(len(result['dates']),21)
            for m,previous in zip(result['models'],old['models']):
                for field in ('mae','rmse','validation','r2'):
                    self.assertAlmostEqual(m[field],previous[field],places=6)
                self.assertGreaterEqual(m['rmse'],m['mae'])
                self.assertEqual(m['hits']+m['missed'],sum(y<result['threshold'] for y in result['actual']))

    def test_no_future(self):
        data,temp = daily(),temperatures()
        rows = samples('A',data,temp)
        train = [r for r in rows if r[0]<SPLIT]
        test = [r for r in rows if r[0]>=SPLIT]
        self.assertEqual(predict(train,test),predict(train,[(d,x,0) for d,x,_ in test]))
        with self.assertRaises(ValueError):
            predict(test,train)
        del temp['A',max(d for z,d in temp if z=='A')-timedelta(days=1)]
        self.assertEqual(len(samples('A',data,temp)),len(rows)-1)
