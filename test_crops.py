import hashlib
import json
import unittest
from collections import Counter
import numpy as np
from PIL import Image
from irrigation.leaf import features, ROOT


class Crops(unittest.TestCase):
    def test_holdout(self):
        data = json.loads((ROOT/'data/crop_sources.json').read_text())
        m = json.loads((ROOT/'static/crop-model.json').read_text())
        self.assertEqual(len(set(r[1] for r in data)),len(data))
        self.assertEqual(len(set(r[3] for r in data)),len(data))
        lookup = {r[3]:r[4]+' · '+r[5] for r in data if r[-1]}
        self.assertEqual(len(lookup),m['test'])
        self.assertEqual(len(data)-len(lookup),m['train'])
        matrix = np.zeros((11,11),dtype=int)
        for name in m['gallery']:
            p = ROOT/'static/leaf-examples'/name
            b = p.read_bytes()
            label = lookup.pop(hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest())
            with Image.open(p) as im:
                x = np.array(features(im))
            logits = np.array(m['weights'])@((x-m['mean'])/m['scale'])+m['bias']
            matrix[m['labels'].index(label),logits.argmax()] += 1
        self.assertFalse(lookup)
        self.assertEqual(matrix.tolist(),m['confusion'])
        self.assertAlmostEqual(np.trace(matrix)/m['test'],m['accuracy'])
