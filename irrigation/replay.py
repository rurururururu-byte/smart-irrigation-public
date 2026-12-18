"""Offline T02-A replay. No hardware driver is loaded."""
import csv
import json
import sqlite3
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'demo.sqlite'
FIELDS = {
    'soil': {'moisture': ('m³/m³', 0, 1), 'soil_c': ('°C', -50, 80)},
    'environment': {'air_c': ('°C', -50, 80), 'rh_pct': ('%', 0, 100)},
    'meter': {'delta_l': ('L', 0, 1e6)}
}


def read_samples(folder, zones):
    for source, fields in FIELDS.items():
        with (folder / (source + '.csv')).open(encoding='utf-8-sig') as stream:
            for line, row in enumerate(csv.DictReader(stream), 2):
                stamp = datetime.fromisoformat(row['time'])
                zone = row.get('zone', 'shared')
                if not stamp.tzinfo or (source != 'environment' and zone not in zones):
                    raise ValueError(f'{source}:{line} 时间或区域错误')
                for metric, (unit, low, high) in fields.items():
                    raw = row[metric]
                    try:
                        value = float(raw)
                        quality = 'ok' if low <= value <= high else 'range'
                    except (TypeError, ValueError):
                        value, quality = None, 'invalid'
                    yield source, line, zone, stamp.isoformat(), metric, raw, (
                        value if quality == 'ok' else None), unit, quality


def simulate(db, cfg, zone):
    streak = 0
    previous = opened = None
    rows = db.execute("""SELECT ts,value FROM samples
        WHERE zone=? AND metric='moisture' ORDER BY julianday(ts)""", (zone,))
    for ts, value in rows:
        now = datetime.fromisoformat(ts)
        if previous and (now - previous).total_seconds() != cfg['step_min'] * 60:
            streak = 0
        previous = now
        streak = streak + 1 if value is not None and value < cfg['start'] else 0
        if opened is None:
            if streak < cfg['count']:
                continue
            opened = now
            event = f"{cfg['run_id']}-{zone}-{ts}"
            action = 'open'
        else:
            minutes = (now - opened).total_seconds() / 60
            if value is not None and value < cfg['stop'] and minutes < cfg['max_min']:
                continue
            action = 'close'
            db.execute('INSERT INTO water VALUES(?,?,?,?,?)',
                       (event, zone, opened.isoformat(), ts, minutes * cfg['flow_l_min']))
            opened, streak = None, 0
        # The baseline actuator acknowledges immediately.
        db.execute('INSERT INTO commands VALUES(?,?,?,?,?,?,?)',
                   (event + action, event, zone, action, ts, ts, 'confirmed'))


def replay(path=DB, folder=ROOT / 'data'):
    cfg = json.loads((ROOT / 'config.json').read_text())
    if not 0 <= cfg['start'] < cfg['stop'] <= 1:
        raise ValueError('阈值顺序错误')
    db = sqlite3.connect(path)
    try:
        with db:
            db.executescript((ROOT / 'schema.sql').read_text())
            db.execute('INSERT INTO runs VALUES(?,?)', (cfg['run_id'], json.dumps(cfg)))
            db.executemany('INSERT INTO samples VALUES(?,?,?,?,?,?,?,?,?)',
                           read_samples(folder, cfg['zones']))
            for zone in cfg['zones']:
                simulate(db, cfg, zone)
    finally:
        db.close()


if __name__ == '__main__':
    replay()
    print('T02-A 已回放至 demo.sqlite')
