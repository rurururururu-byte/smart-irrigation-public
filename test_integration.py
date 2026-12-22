"""Submission 07. No network, accounts or physical actuator required."""
import json
from pathlib import Path
import unittest
from fastapi import HTTPException
from irrigation.lab import Valve, scenario
from irrigation.history import history
from irrigation.api import samples, summary

ROOT = Path(__file__).parent


class Integration(unittest.TestCase):
    def test_history(self):
        for zone in 'ABC':
            for metric in ('soil', 'soil_c'):
                self.assertEqual(len(history(zone, metric)['points']), 77)
        with self.assertRaises(HTTPException) as e:
            history('A', 'unknown')
        self.assertEqual(e.exception.status_code, 422)

    def test_replay(self):
        for z in 'ABC':
            for metric in ('moisture', 'soil_c'):
                self.assertTrue(samples(z, metric, None, None))
        result = summary('T02-A')
        self.assertEqual(result['total_l'], 20)
        commands = result['commands']
        self.assertEqual({r['action'] for r in commands}, {'open','close'})
        self.assertEqual(len({r['id'] for r in commands}), 2)
        for r in commands:
            self.assertEqual(r['event'], result['events'][0]['event'])
            self.assertEqual(r['status'], 'confirmed')
        with self.assertRaises(HTTPException):
            summary('missing')

    def test_protection(self):
        for value, fault in [(1.2,'正常'),(.18,'漂移'),(None,'正常')]:
            v = Valve()
            for t in [0,10,20]:
                v.tick(t,.18,22,.20)
            r = v.tick(30,value,22,.20,fault)
            self.assertEqual((r['action'],r['litres'],r['v']),('关闭',20,value))
            self.assertNotEqual(r['quality'],'有效')
            for t in [40,50,60]:
                self.assertEqual(v.tick(t,.18,22,.20)['active'],t==60)

    def test_threshold(self):
        v = Valve()
        actions = [v.tick(i*10,x,22,.2)['action'] for i,x in enumerate([.19,.19,.19,.28])]
        self.assertEqual(actions,['保持','保持','开启','关闭'])

    def test_all_scenarios(self):
        data = json.loads((ROOT/'static/lab.json').read_text())
        self.assertEqual(len({s['id'] for s in data}),81)
        for s in data:
            fault,z,policy = s['id'].split('/')
            rows = s['rows']
            self.assertEqual(rows,scenario(z,policy,fault))
            self.assertEqual([r['t'] for r in rows],list(range(0,1441,10)))
            closed = [r for r in rows if r['action']=='关闭']
            self.assertEqual(len(closed),s['events'])
            self.assertEqual(sum(r['minutes']*2 for r in closed),s['litres'])
            self.assertEqual(sum(r['action']=='未知' for r in rows),s['unknown'])
            if closed:
                self.assertAlmostEqual(sum(r['minutes'] for r in closed)/len(closed),s['mean_min'],2)
            else:
                self.assertIsNone(s['mean_min'])
