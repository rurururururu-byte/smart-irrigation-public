"""Illustrative water balance, never used for live valve commands."""
import json
import math
from .replay import ROOT
from .crop_demo import WEIGHTS

FORECAST=json.loads((ROOT/'static/forecast.json').read_text())
CROPS={'桑树示范区':(18,1.0),'蓝莓示范区':(23,1.15),'花卉甲区':(15,.8),'花卉乙区':(20,1.1)}
STAGES={'幼苗期':.85,'生长期':1,'开花期':1.2}


def plan(b):
    s=b['settings']
    low,k=CROPS[b.get('plot','桑树示范区')]
    factor=STAGES[s['stage']]*(WEIGHTS[b['plot']]/.5 if 'plot' in b else k)
    low=min(s['high']-1,round(low+(STAGES[s['stage']]-1)*10)) if s['adaptive'] else s['low']
    example=FORECAST['ABC'.index(s['scenario'])]
    model=example['models'][example['selected']]
    i=s['dayIndex']
    delta=model['predicted'][i]-example['models'][0]['predicted'][i]
    loss=max(0,1.5+(s['temp']-25)*.12+(60-s['humidity'])*.025)*factor
    rain=s['rain']*.6
    current=b['samples'][-1][1]['soil.moisture'] if b.get('samples') else s['moisture']
    future=round(min(100,max(0,current+delta-loss+rain)),2)
    target=min(low+5,s['high'])
    gain=b.get('gain',.5)
    deficit=max(0,min(target-future,s["high"]-current))
    reason=('达到湿度上限' if current>=s['high'] else '预计降雨可补足' if rain and future>=low
            else '当前缺水' if current<low else '次日预计缺水' if future<low else '水分充足')
    seconds=min(60*s['minutes'],math.ceil(deficit/gain*30)) if reason in ('当前缺水','次日预计缺水') else 0
    return dict(low=low,target=target,future=future,seconds=seconds,reason=reason,
                gain=gain,loss=round(loss,2),rain=round(rain,2),delta=round(delta,2),
                date=example['dates'][i],model=model['name'])
