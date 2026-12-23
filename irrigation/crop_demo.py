"""Accelerated demo only. Never write synthetic samples to the gateway database."""
import csv
import statistics
from datetime import datetime, timezone, timedelta
from functools import lru_cache
from .replay import ROOT

# WUCOLS III regions 1–4: M, L, M. Illustrative midpoints, not local Kc.
# Mature southern highbush annual mean: doi:10.1080/15538362.2010.510419
WEIGHTS = {'桑树示范区': .5, '花卉甲区': .2, '花卉乙区': .5, '蓝莓示范区': .84}
START = {'桑树示范区':16,'蓝莓示范区':24,'花卉甲区':29,'花卉乙区':19}

@lru_cache(None)
def profile():
    # Median 10-minute bins, Parma summer local time. Only differences in
    # humidity are used, never recast raw RH as calibrated volumetric readings.
    bins=[[] for _ in range(144)]
    with (ROOT/'data/parma/stuard_soil_data.csv').open() as f:
        for r in csv.DictReader(f):
            if not r["ts_generation"].isdigit(): continue
            dt=datetime.fromtimestamp(int(r['ts_generation'])/1000,timezone(timedelta(hours=2)))
            try:
                m,t=float(r['humidity']),float(r['temperature'])
            except ValueError:
                continue
            if 0<m<100 and -5<t<55:
                bins[dt.hour*6+dt.minute//10].append((m,t))
    return [tuple(statistics.median(x) for x in zip(*rows)) for rows in bins]

def sample(ts):
    i,f=divmod(int(ts),10)
    p=profile()
    return tuple(a+(b-a)*f/10 for a,b in zip(p[i%144],p[(i+1)%144]))

def advance(b,now):
    z=b['plot']
    s=b['settings']
    t=int(now)
    prev=b.get('sampleTime',t-1)
    if prev>=t:
        return
    m,temp=sample(t)
    old,_=sample(prev)
    if not b['run']:
        # Scale the dry-down component by plant demand. Preserve the daily
        # profile across wraparound and respect manually entered starting values.
        factor=WEIGHTS[z]/.5
        change=(m-old)*.55*factor
        s['moisture']=round(max(0,min(100,s['moisture']+change)),5)
    b['sampleTime']=t
    b['soilTemp']=round(temp+.25*(s['temp']-28),2)

def capture(b):
    t=b['sampleTime']
    s=b['settings']
    m=s['moisture']
    r=b['run']
    if r and m==r['before']:
        m=min(s['high'],m+max(0,t-r['start'])/30*response(b))
    rows=b.setdefault('samples',[])
    if rows and rows[-1][0]==t:
        rows.pop()
    rows.append((t,{'soil.moisture':round(m,2),'soil.temp':b['soilTemp']}))
    del rows[:-120]

def response(b):
    return {'桑树示范区':.46,'蓝莓示范区':.55,'花卉甲区':.42,'花卉乙区':.52}.get(b.get('plot'),.5)
