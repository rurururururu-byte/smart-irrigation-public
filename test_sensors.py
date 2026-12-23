import unittest
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
from irrigation import sensors as s


class Sensors(unittest.TestCase):
    def test_separation(self):
        with TemporaryDirectory() as folder,patch.object(s,'DB',Path(folder)/'s.sqlite'):
            self.assertEqual(s.snapshot('demo')['status'],'模拟')
            self.assertFalse(s.DB.exists())
            self.assertEqual(s.snapshot()['status'],'未接入')
            s.save('A',{'soil.moisture':12},now=s.time.time()-100)
            self.assertFalse(s.snapshot()['values'])
            s.save('A',{},'通信失败')
            self.assertEqual(s.snapshot()['status'],'通信失败')
            s.save('A',{'soil.moisture':15})
            self.assertEqual(s.snapshot()['status'],'在线')
            self.assertFalse(s.snapshot()['control'])
            self.assertEqual(len(s.snapshot()['history']),3)

    def test_driver(self):
        cfg=s.json.loads((s.ROOT/'sensor.example.json').read_text())
        with self.assertRaises(ValueError):s.validate(cfg)
        cfg.update(confirmed=True,port='mock',plot='A',slave=1)
        cfg['points']['soil.moisture'].update(address=2,scale=.1)
        with patch('minimalmodbus.Instrument') as factory:
            read=factory.return_value.read_register
            read.side_effect=[235,1100,OSError(),220]
            self.assertEqual(s.read(cfg)['soil.moisture'],23.5)
            read.assert_called_once_with(2,functioncode=3,signed=False)
            with self.assertRaises(ValueError):s.read(cfg)
            with self.assertRaises(OSError):s.read(cfg)
            self.assertEqual(s.read(cfg)['soil.moisture'],22)
