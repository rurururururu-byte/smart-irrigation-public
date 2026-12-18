"""Reproduce the baseline in a temporary copy without touching the live demo."""
import hashlib
import json
import platform
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
if not __debug__:
    raise SystemExit('请关闭 Python 优化模式后运行')


def request(path, expected=200):
    try:
        response = urlopen(base + path, timeout=5)
    except HTTPError as error:
        response = error
    with response:
        content = response.read()
        print('GET', path, response.status, len(content), 'bytes')
        assert response.status == expected
        if path.startswith('/api/'):
            body = json.loads(content)
            print(json.dumps(body, ensure_ascii=False))
            return body
        return content


def check(condition, name):
    if not condition:
        raise AssertionError(name)
    print('PASS', name)


def run(*args):
    print('$ python', *args)
    subprocess.run([sys.executable, *args], cwd=work, check=True)


print(datetime.now().astimezone().isoformat(), platform.platform(),
      'Python', platform.python_version(), 'SQLite', sqlite3.sqlite_version)
with tempfile.TemporaryDirectory() as folder:
    work = Path(folder)
    for name in ('data', 'irrigation', 'static'):
        shutil.copytree(ROOT / name, work / name, ignore=shutil.ignore_patterns('__pycache__'))
    for name in ('schema.sql', 'config.json', 'requirements.txt', 'fetch_parma.py'):
        shutil.copy(ROOT / name, work)
    for file in sorted(work.rglob('*')):
        if file.is_file():
            print(hashlib.sha256(file.read_bytes()).hexdigest(), file.relative_to(work))
    run('-m', 'pip', 'check')
    for item in (work / 'requirements.txt').read_text().splitlines():
        from importlib.metadata import version
        package, number = item.split('==')
        check(version(package) == number, item)
    check(not (work / 'demo.sqlite').exists(), '空目录无历史数据库')
    run('fetch_parma.py')
    run('-m', 'irrigation.replay')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = f'http://127.0.0.1:{port}'
    print('$ python -m uvicorn irrigation.api:app --host 127.0.0.1 --port', port)
    server = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'irrigation.api:app',
                               '--host', '127.0.0.1', '--port', str(port)], cwd=work)
    try:
        for _ in range(100):
            try:
                with socket.create_connection(('127.0.0.1', port), timeout=.2):
                    break
            except OSError:
                time.sleep(.1)
        check(server.poll() is None and b'echarts.min.js' in request('/'), '首页引用本地图表')
        check(request('/echarts.min.js') == (work/'static/echarts.min.js').read_bytes(), '本地资源一致')
        check(b'T02-A' in request('/demo.html'), '模拟回放页面可访问')
        check(b'/api/history' in request('/history.js'), '历史页面脚本引用查询接口')
        expected = {'soil': [10966,10862,10838], 'soil_c': [10966,10862,10838],
                    'meter': [10800,10906,10941], 'air': [10964]*3,
                    'rh': [10964]*3, 'co2': [10964]*3, 'gdd': [77]*3}
        for idx, zone in enumerate('ABC'):
            for metric, counts in expected.items():
                series = request(f'/api/history?zone={zone}&metric={metric}')
                scope = zone if metric in ('soil','soil_c','meter') else 'shared'
                check(series['scope']==scope and len(series['points'])==77
                      and series['count']==counts[idx], f'{zone} {metric} 77天及有效读数')
                if metric == 'soil':
                    check(len(series['zeros']) == int(zone!='B'), zone+' 土壤零值提示')
                if metric == 'meter':
                    check(len(series['falls']) == (3 if zone=='C' else 0), zone+' 水表回落')
        single = request('/api/history?zone=C&metric=meter&day=2023-07-29')
        check(single['count']==143 and len(single['falls'])==2, '单日水表异常')
        request('/api/history?zone=A&day=2023-09-14',422)
        request('/api/history?zone=D',422)
        request('/api/history?zone=A&metric=unknown',422)
        summary = '/api/runs/T02-A/summary'
        for i in range(3):
            if i:
                run('-m', 'irrigation.replay')
            result = request(summary)
            event, = result['events']
            check(event['zone'] == 'A' and event['volume_l'] == result['total_l'] == 20
                  and event['start'][11:16] == '08:20' and event['end'][11:16] == '08:30'
                  and [(c['action'], c['zone'], c['event'], c['sent_at'], c['ack_at'], c['status'])
                       for c in result['commands']] ==
                  [(action, 'A', event['event'], event[t], event[t], 'confirmed')
                   for action, t in [('open','start'),('close','end')]], f'第{i+1}轮命令、回执、结算一致')
        rows = []
        for zone in 'ABC':
            samples = request('/api/samples?metric=moisture&zone=' + zone)
            rows.append([r['value'] for r in samples])
            meter = request('/api/samples?metric=delta_l&zone=' + zone)
            check(sum(r['value'] for r in meter) == (20 if zone == 'A' else 0), zone+'区合成水表')
        check(rows == [[.19,.18,.17,.28],[.25,.25,.24,.24],[.24,.24,.23,.23]], '三区12个读数')
        issue, = result['issues']
        check(issue['raw']=='110' and issue['quality']=='range' and issue['value'] is None, '越界隔离')
        path = '/api/samples?zone=A&metric=moisture'
        window = request(path+'&from=2026-12-18T00:10:00Z&to=2026-12-18T00:20:00Z')
        check([r['value'] for r in window] == [.18], '跨时区左闭右开')
        request(path+'&from=2026-12-18T08:10:00',422)
        request(path.replace('zone=A','zone=D'),422)
        request('/api/runs/unknown/summary',404)
        with sqlite3.connect(work/'demo.sqlite') as db:
            for table, count in [('runs',1),('samples',44),('commands',2),('water',1)]:
                check(db.execute('SELECT count(*) FROM '+table).fetchone()[0]==count, f'{table}={count}')
            check(db.execute('PRAGMA integrity_check').fetchone()==('ok',), 'SQLite 完整性')
        db.close()
        file = work/'data/soil.csv'
        original = file.read_text()
        for replacement in ('', '0.20'):
            file.write_text(original.replace(',A,0.18,', ',A,'+replacement+','))
            run('-m','irrigation.replay')
            negative = request(summary)
            check(not negative['commands'] and not negative['events'] and negative['total_l']==0,
                  '第二点为'+(replacement or '空值')+'时无开阀')
        file.write_text(original)
        run('-m','irrigation.replay')
        check(request(summary)==result, '恢复正例后结果完全相同')
    finally:
        server.terminate()
        server.wait(timeout=8)
print('PASS 双库隔离复验完成')
