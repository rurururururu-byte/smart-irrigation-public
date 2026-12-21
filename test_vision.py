import json
import unittest
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent


class Vision(unittest.TestCase):
    def test_no_overlap(self):
        rows = json.loads((ROOT/'data/vision_sources.json').read_text())
        other = json.loads((ROOT/'data/unknown_sources.json').read_text())
        self.assertEqual([len(rows),len(other)],[1692,30])
        for i in (1,3):
            self.assertEqual(len({r[i] for r in rows+other}),1722)
        old = json.loads((ROOT/'data/crop_sources.json').read_text())
        self.assertEqual([r for r in rows if r[-1]],[r for r in old if r[-1]])

    def test_model(self):
        folder = ROOT/'static/vision'
        m = json.loads((folder/'head.json').read_text())
        self.assertEqual(m['train'],1567)
        self.assertEqual(np.shape(m['weights']),(11,256))
        self.assertEqual(np.shape(m['references']),(1567,256))
        self.assertEqual(sum(map(sum,m['confusion'])),125)
        self.assertTrue(0 < m['cutoff'] < 1)
        parts = json.loads((folder/'model.json').read_text())['weightsManifest'][0]
        self.assertEqual(sum(int(np.prod(w['shape']))*4 for w in parts['weights']),(folder/'weights.bin').stat().st_size)
