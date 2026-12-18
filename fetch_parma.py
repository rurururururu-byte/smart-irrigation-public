"""Rebuild the independent Parma V2 history database from verified CSVs."""
import csv
import hashlib
import json
import sqlite3
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data/parma'
URL = 'https://data.mendeley.com/public-api/zip/35wh56287y/download/2'
TABLES = {'soil': 'stuard_soil_data.csv', 'environment': 'stuard_environmental_data.csv',
          'meter': 'stuard_water_meter_data.csv', 'indicators': 'indicators.csv'}


def verify(folder):
    manifest = json.loads((DATA/'manifest.json').read_text())
    if any(not (DATA/item['filename']).exists() for item in manifest):
        archive = folder/'v2.zip'
        subprocess.run(['curl', '-fsSL', URL, '-o', str(archive)], check=True)
        with zipfile.ZipFile(archive) as z:
            for member in z.namelist():
                target = DATA/Path(member).name
                if target.name in set(TABLES.values()) | {'README.TXT'} and not target.exists():
                    target.write_bytes(z.read(member))
    for item in manifest:
        path = DATA/item['filename']
        if hashlib.sha256(path.read_bytes()).hexdigest() != item['content_details']['sha256_hash']:
            raise ValueError(f'校验失败 {path.name}')
        print(path.name, 'SHA256 OK')


def load(db, table, filename):
    with (DATA/filename).open(encoding='utf-8-sig', newline='') as f:
        reader = csv.reader(f)
        cols = [c or 'ts_generation' for c in next(reader)]
        types = {'id':'INTEGER','line':'INTEGER','device_identifier':'TEXT','ts_generation':'INTEGER'}
        schema = ','.join(f'"{c}" {types.get(c,"REAL")}' for c in cols)
        db.execute(f'CREATE TABLE {table} (source_row INTEGER PRIMARY KEY,{schema})')
        fields = ','.join('?' for _ in range(len(cols)+1))
        for n, row in enumerate(reader, 2):
            if row == cols:
                print(table, "skipped header", n)
                continue
            db.execute(f'INSERT INTO {table} VALUES ({fields})',
                       [n]+[None if v in ('NULL','') else v for v in row])
    zone = "CASE line WHEN 1 THEN 'A' WHEN 2 THEN 'B' WHEN 3 THEN 'C' END" if 'line' in cols else "'shared'"
    db.execute(f"""CREATE VIEW {table}_local AS SELECT *, {zone} AS zone,
        strftime('%Y-%m-%dT%H:%M:%f+02:00',ts_generation/1000.0,'unixepoch','+2 hours') AS local_time FROM {table}""")
    db.execute(f'CREATE INDEX {table}_time ON {table}(ts_generation)')
    key = 'device_identifier,ts_generation' if 'device_identifier' in cols else 'ts_generation'
    duplicates = db.execute(f'SELECT sum(n-1) FROM (SELECT count(*) n FROM {table} GROUP BY {key})').fetchone()[0]
    print(table, 'duplicate_keys', duplicates)
    for record in db.execute(f'SELECT zone,count(*),min(local_time),max(local_time) FROM {table}_local GROUP BY zone'):
        if None in record:
            raise ValueError(record)
        print(*record)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        folder = Path(temp)
        verify(folder)
        path = folder/'parma_v2.sqlite'
        db = sqlite3.connect(path)
        with db:
            for name, file in TABLES.items():
                load(db, name, file)
            print('meter zone, min, max, negative steps')
            for r in db.execute('''SELECT zone,min(current_volume),max(current_volume),sum(diff<0)
                FROM (SELECT *,current_volume-lag(current_volume) OVER
                (PARTITION BY device_identifier ORDER BY ts_generation,source_row) diff FROM meter_local)
                GROUP BY zone'''):
                print(*r)
            if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('数据库完整性检查失败')
        db.close()
        path.replace(ROOT/'parma_v2.sqlite')
        print('SQLite integrity OK')
