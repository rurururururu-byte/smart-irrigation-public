"""Read-only local gateway. Run independently from the web server."""
import argparse
import json
import math
import sqlite3
import time
from contextlib import closing
from typing import Literal

from fastapi import APIRouter
from .replay import ROOT

router = APIRouter()
DB = ROOT / 'sensor.sqlite'
POINTS = {
    'soil.moisture': ('土壤含水量', '%VWC', 0, 100),
    'soil.temp': ('土壤温度', '°C', -50, 85),
    'soil.ph': ('土壤 pH', '无量纲', 0, 14),
    'soil.ec': ('土壤电导率', 'mS/cm', 0, 100),
    'env.air.temp': ('空气温度', '°C', -50, 85),
    'env.air.humi': ('空气湿度', '%RH', 0, 100),
    'env.light.lux': ('光照', 'lux', 0, 250000),
    'env.air.co2': ('二氧化碳', 'ppm', 0, 1000000)
}


def validate(cfg):
    if cfg.get('confirmed') is not True or not cfg['plot'].strip() or not cfg['port'].strip():
        raise ValueError('请先核对设备手册、串口和地块')
    if type(cfg['slave']) != int or not 1 <= cfg['slave'] <= 247 or cfg['baud'] <= 0:
        raise ValueError('通信参数无效')
    if not cfg['points']:
        raise ValueError('未配置点位')
    for key, p in cfg['points'].items():
        if (key not in POINTS or type(p['address']) != int or not 0 <= p['address'] <= 65535
                or p['function'] not in (3, 4) or type(p['signed']) != bool
                or type(p['scale']) not in (int, float) or not 0 < p['scale'] < math.inf):
            raise ValueError('请核对寄存器配置 '+key)


def read(cfg):
    import minimalmodbus
    validate(cfg)
    device = minimalmodbus.Instrument(cfg['port'], cfg['slave'])
    with closing(device.serial) as port:
        port.baudrate = cfg['baud']
        port.timeout = 1
        values = {}
        for key, p in cfg['points'].items():
            raw = device.read_register(p['address'], functioncode=p['function'], signed=p['signed'])
            value = raw*p['scale']
            _, _, lo, hi = POINTS[key]
            if not lo <= value <= hi:
                raise ValueError(key)
            values[key] = round(value, 5)
        return values


def save(plot, values, error='', now=None):
    stamp = time.time() if now is None else now
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS readings(ts REAL,plot TEXT,payload TEXT,error TEXT)')
        db.execute('CREATE INDEX IF NOT EXISTS by_time ON readings(ts)')
        db.execute('INSERT INTO readings VALUES(?,?,?,?)',(stamp,plot,json.dumps(values),error))
        db.execute('DELETE FROM readings WHERE ts < ?', (stamp-90*86400,))


def advisory(values):
    moisture = values.get('soil.moisture')
    if moisture is None:
        return '无有效含水量，暂停判断'
    if moisture < 18:
        return '偏干，建议人工核查灌溉需求'
    return '偏湿，建议暂停灌溉' if moisture > 35 else '暂未触发参考阈值'


@router.get('/api/sensors')
def snapshot(source: Literal['live','demo']='live', zone: Literal['桑树示范区','蓝莓示范区','花卉甲区','花卉乙区']='桑树示范区'):
    now = time.time()
    rows = []
    if source == 'demo':
        from .watering import beds, lock, plan
        with lock:
            bed=beds[zone]
            history=list(bed['samples'])
            ts,values=history[-1]
            return dict(source=source,status='模拟',plot=zone,ts=ts,values=values,control=False,
                        advice=plan(bed)['reason'],points=POINTS,history=history)
    elif DB.exists():
        with closing(sqlite3.connect(f'file:{DB}?mode=ro',uri=True)) as db:
            rows = db.execute('SELECT * FROM readings ORDER BY ts DESC LIMIT 120').fetchall()
    ts, plot, payload, error = rows[0] if rows else (None,'','{}','')
    status = ('模拟' if source=='demo' else '未接入' if ts is None else
              '采集超时' if not 0 <= now-ts <= 90 else error or '在线')
    values = json.loads(payload) if status in ('在线','模拟') else {}
    return dict(source=source,status=status,plot=plot,ts=ts,values=values,control=False,
                advice=advisory(values),points=POINTS,
                history=[(s,json.loads(data)) for s,name,data,err in reversed(rows) if name==plot])


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--once',action='store_true')
    args=parser.parse_args()
    config=json.loads((ROOT/'sensor.local.json').read_text())
    validate(config)
    while True:
        start=time.monotonic()
        try:
            result, message=read(config),''
        except (OSError, ValueError) as exc:
            result, message={},'读数异常' if isinstance(exc,ValueError) else '通信失败'
        save(config['plot'],result,message)
        print(message or result,flush=True)
        if args.once:
            break
        time.sleep(max(0,30-time.monotonic()+start))
