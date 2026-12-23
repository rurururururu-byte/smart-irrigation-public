"""Single-worker irrigation simulator and commissioned gateway boundary."""
import asyncio
import json
import time
import uuid
from datetime import datetime, timezone, timedelta
from threading import RLock
from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr
from .control import password_check
from .sensors import snapshot
from .crop_demo import advance, capture, response, START
from .strategy import plan, FORECAST

router = APIRouter(prefix='/api/v1/irrigation')
ZONES = ('桑树示范区','蓝莓示范区','花卉甲区','花卉乙区')
lock = RLock()
# A commissioned adapter owns independent cutoff, interlocks, deduplication and readback.
gateways = {}
TZ = timezone(timedelta(hours=8))


class Stop(BaseModel):
    reason: str = Field(min_length=1,max_length=100)
    source: Literal['live','demo']='live'
    password: SecretStr = SecretStr('')
    idempotencyKey: uuid.UUID = Field(default_factory=uuid.uuid4)


class Start(Stop):
    durationSec: int = Field(strict=True,ge=1,le=1800)


class Settings(BaseModel):
    adaptive: bool=False
    stage: Literal['幼苗期','生长期','开花期']='生长期'
    scenario: Literal['A','B','C']='A'
    dayIndex: int=Field(default=0,ge=0,lt=min(len(x['dates']) for x in FORECAST))
    temp: float=Field(default=28,ge=-20,le=55)
    humidity: float=Field(default=60,ge=0,le=100)
    rain: float=Field(default=0,ge=0,le=200)
    auto: bool
    low: int = Field(ge=1,le=99)
    high: int = Field(ge=2,le=100)
    minutes: int = Field(ge=1,le=30)
    moisture: float = Field(ge=0,le=100)
    daily: bool
    at: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')


def fresh():
    return dict(settings=Settings(auto=False,low=18,high=35,minutes=5,moisture=16,
                daily=False,at='06:00').model_dump(),run=None,logs=[],last=0,day='',keys=[])


beds={z:dict(fresh(),plot=z) for z in ZONES}
for b in beds.values():
    b['settings'].update(adaptive=True,moisture=START[b['plot']])
    advance(b,time.time())
    capture(b)


def record(b,t,text):
    b['logs']=[dict(time=t,text=text)]+b['logs'][:49]


def finish(b,t,why):
    r=b['run']
    if r:
        seconds=max(0,min(r['durationSec'],int(t-r['start'])))
        record(b,t,f'{why} · {seconds} 秒 · 模拟用水 {seconds/30:.2f} L')
        litres=seconds/30
        s=b['settings']
        before=r['before']
        gain=response(b)
        unchanged=s['moisture']==before
        after=round(min(s['high'],before+litres*gain),2) if unchanged else s['moisture']
        s['moisture']=after
        if unchanged and litres>=1 and after>before and after<s['high']:
            b['gain']=round(.7*b.get('gain',.5)+.3*min(1,max(.2,(after-before)/litres)),3)
        b.setdefault('history',[]).append(dict(ts=t,baseline=r['baseline'],litres=litres,before=before,after=after,reason=r['reason']))
        b['history']=b['history'][-100:]
        b['run']=None


def begin(b,t,seconds,reason):
    if b['run']:
        raise HTTPException(409,'已有灌溉任务')
    if b['settings']['moisture']>=b['settings']['high']:
        raise HTTPException(409,'含水量达到上限，禁止开启')
    b['run']=dict(baseline=2*b["settings"]["minutes"],before=b["settings"]["moisture"],start=t,end=t+seconds,durationSec=seconds,reason=reason)
    b['last']=t
    record(b,t,f'{reason} · 开阀 {seconds} 秒')


def tick(b,t):
    if 'plot' in b:
        advance(b,t)
    s=b['settings']
    r=b['run']
    if r and t>=r['end']:
        finish(b,r['end'],'到时关阀')
    if s['moisture']>=s['high']:
        finish(b,t,'湿度上限关阀')
    if 'plot' in b:
        capture(b)
    dt=datetime.fromtimestamp(t,TZ)
    day=dt.date().isoformat()
    due=s['daily'] and dt.strftime('%H:%M')==s['at'] and b['day']!=day
    if due:
        b['day']=day
        if b['run'] or t-b['last']<600 or s['moisture']>=s['high']:
            record(b,t,'定时跳过 · 运行中、间隔不足或湿度过高')
        else:
            begin(b,t,s['minutes']*60,'每日定时')
    if s['auto'] and not b['run'] and t-b['last']>=3600:
        decision=plan(b)
        if decision['seconds']:
            begin(b,t,decision['seconds'],decision['reason'])


async def scheduler():
    while True:
        with lock:
            for b in beds.values():
                tick(b,time.time())
        await asyncio.sleep(1)


def check(zone,request):
    if zone not in beds:
        raise HTTPException(404,'未知地块')
    host=request.headers.get('host','')
    if (request.client.host!='127.0.0.1' or host not in ('127.0.0.1:8055','127.0.0.1:8056')
        or request.headers.get('origin','http://'+host)!='http://'+host):
        raise HTTPException(403,'仅允许本机同源操作')


@router.get('/{zone}')
def status(zone:str,request:Request):
    check(zone,request)
    with lock:
        b=beds[zone]
        return dict(now=time.time(),plans={z:dict(plan(v),active=bool(v['run']),moisture=v['samples'][-1][1]['soil.moisture'],auto=v['settings']['auto']) for z,v in beds.items()},demo=json.loads(json.dumps({k:v for k,v in b.items() if k!='samples'})),ready=zone in gateways)


@router.put('/{zone}/demo')
def configure(zone:str,data:Settings,request:Request):
    check(zone,request)
    if data.low>=data.high:
        raise HTTPException(422,'启动阈值必须低于停灌阈值')
    with lock:
        b=beds[zone]
        b['settings']=data.model_dump()
        record(b,time.time(),'更新模拟策略')
        tick(b,time.time())
    return {'saved':True}


def dispatch(zone,data,request):
    check(zone,request)
    start=isinstance(data,Start)
    key=str(data.idempotencyKey)
    if data.source=='live':
        gateway=gateways.get(zone)
        if gateway is None or request.headers['host']!='127.0.0.1:8055':
            raise HTTPException(403,'现场网关未验收，禁止下发')
        password_check(data.password.get_secret_value())
        if start:
            sensor=snapshot()
            if sensor['plot']!=zone or sensor['status']!='在线' or sensor['values'].get('soil.moisture',100)>=35:
                raise HTTPException(409,'缺少本区有效读数或已达湿度上限')
        return gateway.start_timed(data.durationSec,data.reason,key) if start else gateway.stop(data.reason,key)
    with lock:
        b=beds[zone]
        t=time.time()
        if key not in b['keys']:
            if start:
                begin(b,t,data.durationSec,'手动模拟')
            else:
                finish(b,t,'紧急停灌')
                b['settings'].update(auto=False,daily=False)
                record(b,t,'已暂停模拟定时和智能策略')
            b['keys']=[key]+b['keys'][:99]
        return dict(code=0,data=dict(accepted=True,confirmed=True,source='demo',requestId=key,
                    end=(b['run'] or {}).get('end')))


@router.post('/{zone}/start')
def start(zone:str,data:Start,request:Request):
    return dispatch(zone,data,request)


@router.post('/{zone}/stop')
def stop(zone:str,data:Stop,request:Request):
    return dispatch(zone,data,request)
