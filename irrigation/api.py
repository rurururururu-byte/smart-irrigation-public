import sqlite3
from contextlib import closing
from datetime import datetime
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

from .replay import DB, ROOT
from .history import router

app = FastAPI(title='分区灌溉 · 离线回放', version='0.1', docs_url=None, redoc_url=None)


def query(sql, args=()):
    with closing(sqlite3.connect(f'file:{DB}?mode=ro', uri=True)) as db:
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute(sql, args)]


@app.get('/api/samples')
def samples(zone: Literal['A', 'B', 'C', 'shared'],
            metric: Literal['moisture', 'soil_c', 'air_c', 'rh_pct', 'delta_l'],
            start: Optional[datetime] = Query(None, alias='from'),
            end: Optional[datetime] = Query(None, alias='to')):
    if any(t and not t.tzinfo for t in (start, end)) or (start and end and start >= end):
        raise HTTPException(422, '请使用带时区的起止时间，结束应晚于开始')
    rows = query('SELECT * FROM samples WHERE zone=? AND metric=? ORDER BY julianday(ts)',
                 (zone, metric))
    return [r for r in rows if (not start or datetime.fromisoformat(r['ts']) >= start)
            and (not end or datetime.fromisoformat(r['ts']) < end)]


@app.get('/api/runs/{run_id}/summary')
def summary(run_id: str):
    if not query('SELECT id FROM runs WHERE id=?', (run_id,)):
        raise HTTPException(404, '未知运行编号')
    events = query('SELECT * FROM water')
    return dict(run_id=run_id, events=events, commands=query('SELECT * FROM commands'),
                total_l=sum(e['volume_l'] for e in events),
                issues=query("SELECT * FROM samples WHERE quality!='ok'"))


from .ewelink import cloud
app.include_router(cloud)
app.include_router(router)
app.mount('/', StaticFiles(directory=ROOT / 'static', html=True))
