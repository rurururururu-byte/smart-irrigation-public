import json
import unittest
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
from irrigation.leaf import ROOT, features, LABELS


class LeafTest(unittest.TestCase):
    def test_leaf_groups(self):
        records = json.loads((ROOT/'data/leaf_sources.json').read_text())
        self.assertEqual(len(records),300)
        for index in (0,1,2,3):
            self.assertEqual(len(set(row[index] for row in records)),300)
        self.assertEqual(Counter((n[0],int(Path(n).stem.split('-')[1])>=80) for n,*_ in records),
                         {(str(i),test):20 if test else 80 for i in range(3) for test in (False,True)})

    def test_feature_shape(self):
        model = json.loads((ROOT/'static/leaf-model.json').read_text())
        self.assertEqual(model['labels'],LABELS)
        for mode in ('RGB','L','RGBA'):
            x = features(Image.new(mode,(320,240)))
            self.assertEqual(len(x),234)
            z = (np.array(x)-model['mean'])/model['scale']
            self.assertTrue(np.isfinite(np.array(model['weights'])@z+model['bias']).all())

    def test_metrics(self):
        m = json.loads((ROOT/'static/leaf-model.json').read_text())
        self.assertEqual([sum(r) for r in m['confusion']],[20]*3)
        self.assertAlmostEqual(np.trace(m['confusion'])/m['test'],m['accuracy'])
