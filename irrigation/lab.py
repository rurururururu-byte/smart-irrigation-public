"""Offline teaching simulation. Time in minutes, VWC in fractions, flow in L/min."""
import csv
import json
import sqlite3
import time
import tracemalloc
from pathlib import Path
from .drift import Drift

ROOT = Path(__file__).resolve().parents[1]
CFG = json.loads((ROOT/'config.json').read_text())
STAGES = {'苗期': (.18,.19,.18), '开花': (.20,.21,.20), '膨果': (.22,.23,.22)}
STRATEGIES = ('固定', '分区阶段', '短脉冲')
FAULTS = ('正常','缺测','突变','离线','低温','回执超时','重复回执','断电','漂移')


def threshold(zone, stage, strategy):
    if strategy in ('固定', '短脉冲'):
        return CFG['start']
    if strategy != '分区阶段':
        raise ValueError('未知策略')
    return STAGES[stage]['ABC'.index(zone)]


class Valve:
    def __init__(self, pulse=False, paired=False):
        self.drift = Drift() if paired else None
        self.max_minutes = min(10 if pulse else 30, CFG['max_min'])
        self.start = None
        self.low = 0
        self.last = None
        self.previous = None
        self.ledger = {}
        self.locked = False

    def tick(self, t, value, temp, limit, fault='正常', final=False, reference=None):
        if t in self.ledger:
            return self.ledger[t]
        if self.last is not None and t < self.last:
            raise ValueError('时间倒序')
        gap = self.last is not None and t-self.last != CFG['step_min']
        self.last = t
        start = self.start
        deadline = start+self.max_minutes if start is not None else None
        quality = '有效'
        if value is None or temp is None:
            quality = '缺测'
        elif not 0 <= value <= 1 or not -50 <= temp <= 80:
            quality = '越界'
        elif gap:
            quality = '采样中断'
        elif self.previous is not None and abs(value-self.previous) > .15:
            quality = '跳变'
        if self.drift:
            valid = quality == '有效' and fault not in ('断电','离线')
            delta, status = self.drift.check(value, reference, valid)
            if quality == '有效' and valid:
                quality = status
        self.previous = value if quality == '有效' else None
        blocked = quality != '有效' or fault in ('离线','断电') or temp < 2
        self.low = self.low+1 if not blocked and value < limit else 0
        action, litres, minutes, at = '保持',0,0,t
        if deadline is not None and t >= deadline:
            reason,at = '限时保护',deadline
        elif blocked:
            reason = quality if quality != '有效' else ('低温' if temp < 2 else fault)
        elif value >= CFG['stop']:
            reason = '达到停止阈值'
        elif self.locked:
            reason = '等待人工核验'
        elif start is not None:
            reason = '灌溉中'
        elif final:
            reason = '周期结束，不再新开阀'
        elif self.low >= CFG['count']:
            reason = '持续低墒'
            if fault == '回执超时':
                self.locked = True
                action,litres,reason = '未知',None,'未回读，锁定'
            else:
                self.start,action = t,'开启'
                if fault == '重复回执':
                    reason += '，重复回执已忽略'
        else:
            reason = '等待连续低墒' if self.low else '无需启动'
        if start is not None and (at == deadline or blocked or value >= CFG['stop']):
            self.start = None
            minutes = at-start
            action,litres = '关闭',minutes*CFG['flow_l_min']
            if fault in ('离线','回执超时'):
                self.locked = True
                action,litres,reason = '未知',None,'关闭未确认，锁定'
        row = dict(t=t, at=at, v=value, temp=temp, limit=limit, quality=quality,
                   count=self.low, action=action, reason=reason, litres=litres,
                   minutes=minutes, active=self.start is not None, locked=self.locked)
        if action != '保持':
            self.low = 0
        if self.drift:
            row.update(reference=reference, delta=delta)
        self.ledger[t] = row
        return row


def scenario(zone, strategy, fault):
    if CFG['step_min'] != 10 or CFG['max_min'] != 20 or CFG['count'] != 3:
        raise ValueError('教学场景固定使用 10 分钟步长、20 分钟上限、3 次连续采样')
    valve = Valve(strategy == '短脉冲', paired=True)
    state = [.19,.225,.245]['ABC'.index(zone)]
    rows = []
    for i in range(145):
        stage = list(STAGES)[min(i//48,2)]
        event = '正常'
        if zone == 'A':
            if fault in ('回执超时','重复回执') and valve.low == 2 and not any(r['fault']==fault for r in rows):
                event = fault
            elif fault not in ('回执超时','重复回执') and 2 <= i <= 5:
                event = fault
        value = {'缺测':None,'突变':.9}.get(event,state)
        # Only the signal generator knows the injected drift.
        if event == '漂移':
            value = round(state + (i-1)*.006, 5)
        temp = 1 if event=='低温' else 22
        limit = threshold(zone,stage,strategy)
        row = valve.tick(i*10,value,temp,limit,'正常' if event=='漂移' else event,final=i==144,reference=state)
        row.update(stage=stage,actual=state,fault=event)
        rows.append(row)
        # Teaching bucket: 500 L equivalent volume, identical external loss in both runs.
        loss = .002 if 36 <= i < 108 else .0008
        state = round(max(0,min(.45,state-loss+(CFG['flow_l_min']*10/500 if row['active'] else 0))),5)
    return rows


def summary(rows):
    closed = [r for r in rows if r['action']=='关闭']
    applied = sum(r['active'] for r in rows[:-1])*10*CFG['flow_l_min']
    stored = round(500*(rows[-1]['actual']-rows[0]['actual']), 5)
    return dict(applied=applied, stored=stored, net=round(applied-stored,5),
                end_pct=round(100*rows[-1]['actual'],3),
                litres=sum(r['litres'] for r in closed), events=len(closed),
                mean_min=sum(r['minutes'] for r in closed)/len(closed) if closed else None,
                unknown=sum(r['action']=='未知' for r in rows),
                deficit_min=sum(r['actual']<.18 for r in rows[:-1])*10,
                false_starts=sum(r['action']=='开启' and r['actual']>=r['limit'] for r in rows))


def build(path):
    results = []
    with sqlite3.connect(path) as db:
        db.execute('CREATE TABLE IF NOT EXISTS experiments(id TEXT PRIMARY KEY, payload TEXT)')
        for fault in FAULTS:
            for zone in 'ABC':
                for strategy in STRATEGIES:
                    rows = scenario(zone,strategy,fault)
                    key = '/'.join((fault,zone,strategy))
                    result = dict(id=key,rows=rows,**summary(rows))
                    db.execute('INSERT OR REPLACE INTO experiments VALUES(?,?)',(key,json.dumps(result)))
                    results.append(result)
    db.close()
    return results


if __name__ == '__main__':
    results = build(ROOT/'lab.sqlite')
    (ROOT/'static/lab.json').write_text(json.dumps(results,ensure_ascii=False,separators=(',',':')))
    with (ROOT/'static/compare.csv').open('w',encoding='utf-8-sig',newline='') as out:
        writer = csv.writer(out,lineterminator='\n')
        writer.writerow(['故障/区域/策略','确认升数','次数','平均分钟','未知','低于18%分钟','误启动','确认用水降幅%','整轮均耗时ms','峰值KiB','期末VWC%','模型入水L','储水变化L','净消耗L'])
        for r in results:
            args = r['id'].split('/')
            base = next(x['litres'] for x in results if x['id']==r['id'].rsplit('/',1)[0]+'/固定')
            saving = round(100*(1-r['litres']/base),2) if base and args[0]=='正常' else ''
            tracemalloc.start()
            start = time.perf_counter()
            for _ in range(10):
                scenario(args[1],args[2],args[0])
            ms = (time.perf_counter()-start)*100
            peak = tracemalloc.get_traced_memory()[1]
            tracemalloc.stop()
            writer.writerow([r[k] for k in ('id','litres','events','mean_min','unknown','deficit_min','false_starts')]+[saving,round(ms,3),round(peak/1024,2),r['end_pct'],r['applied'],r['stored'],r['net']])
