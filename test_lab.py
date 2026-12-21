import csv
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from irrigation.lab import ROOT, Valve, build, scenario, summary


class Lab(unittest.TestCase):
    def test_reference_three_runs(self):
        for _ in range(3):
            zones = {z:Valve() for z in 'ABC'}
            with (ROOT/'data/soil.csv').open() as f:
                for row in csv.DictReader(f):
                    zones[row['zone']].tick(int(row['time'][14:16]),float(row['moisture']),float(row['soil_c']),.20)
            self.assertEqual([sum(r['litres'] for r in v.ledger.values()) for v in zones.values()],[20,0,0])
            self.assertEqual([r['action'] for r in zones['A'].ledger.values()],['保持','保持','开启','关闭'])

    def test_boundary_and_recovery(self):
        for bad in [None,1.3,.20,.8]:
            v = Valve()
            for n,x in enumerate([.18,.17,bad,.17,.17,.17]):
                r = v.tick(n*10,x,22,.20)
                self.assertEqual(r['active'],n==5)

    def test_deadline_and_duplicate(self):
        v = Valve()
        for t in (0,10,20):
            v.tick(t,.15,22,.20)
        r = v.tick(80,None,22,.20)
        self.assertEqual((r['at'],r['litres']),(40,40))
        self.assertIs(v.tick(80,None,22,.20),r)
        with self.assertRaises(ValueError):
            v.tick(50,.18,22,.20)

    def test_fault_isolation(self):
        for f in ['缺测','离线','低温','突变','漂移','断电']:
            self.assertFalse(any(r['active'] for r in scenario('A','固定',f)[2:6]))
            self.assertEqual(scenario('B','固定',f),scenario('B','固定','正常'))

    def test_receipts(self):
        for strategy in ('固定','分区阶段'):
            r = summary(scenario('A',strategy,'回执超时'))
            self.assertEqual((r['unknown'],r['litres']),(1,0))
            self.assertEqual(summary(scenario('A',strategy,'重复回执')),summary(scenario('A',strategy,'正常')))

    def test_storage(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'lab.sqlite'
            rows = build(p)
            db = sqlite3.connect(p)
            self.assertEqual(db.execute('select count(*) from experiments').fetchone()[0],81)
            self.assertEqual(json.loads(db.execute('select payload from experiments where id=?',(rows[0]['id'],)).fetchone()[0]),rows[0])
            db.close()

    def test_balance(self):
        for z in 'ABC':
            for mode in ('固定','分区阶段','短脉冲'):
                rows = scenario(z,mode,'正常')
                result = summary(rows)
                self.assertAlmostEqual(result['net'],100.8)
                self.assertEqual(result['applied'],result['litres'])
                if mode == '短脉冲':
                    self.assertLessEqual(max(r['minutes'] for r in rows),10)
