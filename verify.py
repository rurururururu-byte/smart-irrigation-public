"""Run with the local API listening on 8055."""
import json
import platform
import resource
import sqlite3
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from irrigation.replay import replay, DB


def get(path, expected=200):
    try:
        with urlopen('http://127.0.0.1:8055/api/' + path, timeout=4) as r:
            status, body = r.status, json.load(r)
    except HTTPError as e:
        status, body = e.code, json.load(e)
    print(path, status)
    assert status == expected
    return body


print(platform.system(), platform.machine(), platform.python_version(), sqlite3.sqlite_version)
for n in range(3):
    start = time.perf_counter()
    replay()
    print('Replay', n + 1, round((time.perf_counter()-start)*1000, 3), 'ms')
    result = get('runs/T02-A/summary')
    assert result['total_l'] == 20 and len(result['events']) == 1
    event = result['events'][0]
    assert event['zone'] == 'A'
    assert [(c['action'], c['ack_at'][11:16]) for c in result['commands']] == [
        ('open', '08:20'), ('close', '08:30')]
    assert all(c['event'] == event['event'] and c['status'] == 'confirmed'
               for c in result['commands'])
    assert len(result['issues']) == 1 and result['issues'][0]['raw'] == '110'
print(json.dumps(result, ensure_ascii=False, indent=2))
with sqlite3.connect(DB) as db:
    counts = db.execute('SELECT source,count(*) FROM samples GROUP BY source').fetchall()
    print(counts)
    assert counts == [('environment',8),('meter',12),('soil',24)]
for zone in 'ABC':
    assert len(get(f'samples?zone={zone}&metric=moisture')) == 4
assert len(get('samples?zone=A&metric=moisture&from=2026-12-18T00:10:00Z&to=2026-12-18T00:20:00Z')) == 1
print(get('samples?zone=D&metric=moisture',422))
get('runs/unknown/summary',404)
print('PASS | verifier peak RSS (macOS bytes)', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
