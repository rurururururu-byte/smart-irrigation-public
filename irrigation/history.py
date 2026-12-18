"""Read-only Parma V2 series. All dates use trial-local summer time."""
import sqlite3
from contextlib import closing
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from .replay import ROOT

router = APIRouter()
FIELDS = {
    'soil': ('soil', 'humidity'), 'soil_c': ('soil', 'temperature'),
    'air': ('environment', 'temperature'), 'rh': ('environment', 'humidity'),
    'co2': ('environment', 'co2'), 'meter': ('meter', 'current_volume'),
    'gdd': ('indicators', 'gdd')
}


@router.get('/api/history')
def history(zone: Literal['A', 'B', 'C'], metric: str = 'soil', day: Optional[date] = None):
    if metric not in FIELDS or (day and not date(2023, 6, 29) <= day <= date(2023, 9, 13)):
        raise HTTPException(422, '指标或日期超出试验范围')
    table, column = FIELDS[metric]
    path = ROOT / 'parma_v2.sqlite'
    if not path.is_file():
        raise HTTPException(503, '请在项目目录运行 python3 fetch_parma.py 导入历史库')
    scope = zone if table in ('soil', 'meter') else 'shared'
    # Compute lag before filtering to retain changes across midnight.
    sql = f"""SELECT local_time, {column}, {column} < lag({column}) OVER
              (ORDER BY ts_generation) FROM {table}_local
              WHERE zone=? ORDER BY ts_generation"""
    groups = {}
    falls = []
    zeros = []
    count = 0
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)) as db:
        for stamp, value, down in db.execute(sql, (scope,)):
            if day and stamp[:10] != day.isoformat():
                continue
            key = stamp[:23] if day else stamp[:10]
            values = groups.setdefault(key, [])
            if value is not None:
                count += 1
                values.append(value)
            if metric == 'soil' and value == 0:
                zeros.append(stamp[:19])
            if metric == 'meter' and down:
                falls.append(stamp[:19])
    points = []
    for key, values in groups.items():
        value = None
        if values:
            value = values[-1] if day or metric == 'meter' else round(sum(values)/len(values), 3)
        points.append([key, value, len(values)])
    return dict(scope=scope, points=points, count=count, falls=falls, zeros=zeros)
