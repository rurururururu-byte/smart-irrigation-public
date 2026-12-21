"""Offline next-day soil humidity forecast and simulated inspection alerts."""
import csv
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import mean, quantiles

ROOT = Path(__file__).resolve().parents[1]
LOCAL = timezone(timedelta(hours=2))
SPLIT = '2023-08-24'


def daily():
    groups = defaultdict(list)
    with (ROOT/'data/parma/stuard_soil_data.csv').open() as source:
        for r in csv.DictReader(source):
            if r['humidity'] in ('', 'NULL', 'humidity'):
                continue
            value = float(r['humidity'])
            if 0 < value <= 100:
                day = datetime.fromtimestamp(int(r['ts_generation'])/1000, LOCAL).date()
                groups['ABC'[int(r['line'])-1], day].append(value)
    return {key: mean(values) for key, values in groups.items() if len(values) >= 100}


def fit(series, zone):
    pairs = [(d.isoformat(), series[z, d-timedelta(days=1)], y)
             for (z,d), y in sorted(series.items())
             if z == zone and (z,d-timedelta(days=1)) in series]
    train = [(x,y) for d,x,y in pairs if d < SPLIT]
    mx, my = map(mean, zip(*train))
    slope = sum((x-mx)*(y-my) for x,y in train)/sum((x-mx)**2 for x,y in train)
    threshold = quantiles([y for x,y in train], n=4, method='inclusive')[0]
    rows = []
    for day,x,y in pairs:
        if day >= SPLIT:
            pred = my+slope*(x-mx)
            rows.append(dict(day=day, actual=y, predicted=pred, previous=x,
                             alert=pred<threshold, low=y<threshold))
    return dict(zone=zone, samples=len(train), slope=slope, intercept=my-slope*mx,
                threshold=threshold, rows=rows,
                mae=mean(abs(r['actual']-r['predicted']) for r in rows),
                baseline=mean(abs(r['actual']-r['previous']) for r in rows))


if __name__ == '__main__':
    series = daily()
    results = [fit(series,z) for z in 'ABC']
    (ROOT/'static/training.json').write_text(json.dumps(results, indent=2)+'\n')
    for r in results:
        print(r['zone'], r['samples'], len(r['rows']), round(r['mae'],3), round(r['baseline'],3))
