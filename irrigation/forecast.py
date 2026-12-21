"""Frozen one-day forecasts. Validation folds precede the untouched-by-fit test period."""
import csv
import json
from collections import defaultdict
from datetime import datetime, timedelta
from statistics import mean, quantiles

from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from .train import ROOT, LOCAL, SPLIT, daily

FOLDS = ('2023-08-03', '2023-08-10', '2023-08-17', SPLIT)
NAMES = ('前日值', '线性回归', '随机森林', '梯度提升')


def temperatures():
    readings = defaultdict(list)
    with (ROOT/'data/parma/stuard_soil_data.csv').open() as f:
        for r in csv.DictReader(f):
            if r['temperature'] in ('temperature', 'NULL', ''):
                continue
            stamp = datetime.fromtimestamp(int(r['ts_generation'])/1000, LOCAL)
            value = float(r['temperature'])
            if -50 <= value <= 80:
                readings['ABC'[int(r['line'])-1], stamp.date()].append(value)
    return {k: mean(v) for k,v in readings.items() if len(v)>=100}


def samples(zone, moisture, temp):
    result = []
    for (z,date), target in sorted(moisture.items()):
        lag = z,date-timedelta(days=1)
        if z == zone and lag in moisture and lag in temp:
            result.append((date.isoformat(), [moisture[lag], temp[lag]], target))
    return result


def predict(train, test):
    if not train or not test or train[-1][0] >= test[0][0]:
        raise ValueError('需要互不重叠的有序训练段和验证段')
    x = [r[1] for r in train]
    y = [r[2] for r in train]
    future = [r[1] for r in test]
    models = [LinearRegression(), RandomForestRegressor(n_estimators=80, min_samples_leaf=3,
              max_depth=4, random_state=6), GradientBoostingRegressor(n_estimators=40,
              max_depth=2, min_samples_leaf=3, learning_rate=.05, random_state=6)]
    return [[r[0] for r in future]]+[m.fit(x,y).predict(future).clip(0,100).tolist() for m in models]


def compare(zone, rows):
    train = [r for r in rows if r[0]<SPLIT]
    test = [r for r in rows if r[0]>=SPLIT]
    errors = [[] for _ in NAMES]
    for start,end in zip(FOLDS,FOLDS[1:]):
        check = [r for r in train if start<=r[0]<end]
        for values, pred in zip(errors,predict([r for r in train if r[0]<start],check)):
            values.extend(abs(r[2]-v) for r,v in zip(check,pred))
    threshold = quantiles([r[2] for r in train],n=4,method='inclusive')[0]
    y = [r[2] for r in test]
    models = []
    for name,err,p in zip(NAMES,errors,predict(train,test)):
        models.append(dict(name=name, validation=mean(err), mae=float(mean_absolute_error(y,p)),
                           rmse=float(mean_squared_error(y,p)**.5), r2=float(r2_score(y,p)),
                           predicted=p, hits=sum(a<threshold and b<threshold for a,b in zip(y,p)),
                           missed=sum(a<threshold<=b for a,b in zip(y,p)),
                           false=sum(b<threshold<=a for a,b in zip(y,p))))
    return dict(zone=zone, samples=len(train), valid=len(errors[0]), dates=[r[0] for r in test],
                actual=y, threshold=threshold, models=models,
                selected=min(range(len(models)), key=lambda i:models[i]['validation']))


def run():
    data,temp = daily(),temperatures()
    return [compare(z,samples(z,data,temp)) for z in 'ABC']


if __name__ == '__main__':
    results = run()
    (ROOT/'static/forecast.json').write_text(json.dumps(results,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    with (ROOT/'static/forecast.csv').open('w',encoding='utf-8-sig',newline='') as out:
        writer = csv.writer(out,lineterminator='\n')
        writer.writerow(['分区','模型','按验证选用','训练对数','验证天数','测试天数','验证MAE','测试MAE','RMSE','R²','命中','漏报','误报'])
        for r in results:
            for i,m in enumerate(r['models']):
                writer.writerow([r['zone'],m['name'],int(i==r['selected']),r['samples'],r['valid'],len(r['dates'])]+
                                [round(m[k],4) for k in ('validation','mae','rmse','r2','hits','missed','false')])
