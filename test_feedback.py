import hashlib
import json
import unittest
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent


class FeedbackTests(unittest.TestCase):
    def test_index_and_split(self):
        rows = json.loads((ROOT/'data/vision_sources.json').read_text())
        hold = json.loads((ROOT/'static/vision/holdout.json').read_text())
        head = json.loads((ROOT/'static/vision/head.json').read_text())
        self.assertEqual(set(hold),set(head['gallery']))
        self.assertEqual(len(hold),125)
        unused = {r[3]:r for r in rows if r[-1]}
        for name,item in hold.items():
            raw = (ROOT/'static/leaf-examples'/name).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(),item['hash'])
            header = f'blob {len(raw)}'.encode()+bytes([0])
            record = unused.pop(hashlib.sha1(header+raw).hexdigest())
            self.assertEqual(head['labels'][item['label']],record[4]+' · '+record[5])
        self.assertFalse(unused)

    def test_reproduce_initial_matrix(self):
        hold = json.loads((ROOT/'static/vision/holdout.json').read_text())
        m = json.loads((ROOT/'static/vision/head.json').read_text())
        x = np.array([r['vec'] for r in hold.values()])
        z = x @ np.array(m['weights']).T+m['bias']
        p = np.exp(z-z.max(axis=1,keepdims=True))
        p /= p.sum(axis=1,keepdims=True)
        accept = ((x @ np.array(m['references']).T).max(axis=1)>=m['cutoff']) & (p.max(axis=1)>=m['minimum'])
        matrix = np.zeros((11,12),dtype=int)
        for row,j in zip(hold.values(),np.where(accept,p.argmax(axis=1),11)):
            matrix[row['label'],j]+=1
        self.assertEqual(m['confusion'],matrix.tolist())
