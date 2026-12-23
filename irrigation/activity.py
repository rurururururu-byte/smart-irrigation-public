"""Display only allowlisted fields from switch logs and schedule snapshots."""
import json
import re
from datetime import datetime, timezone, timedelta

CST = timezone(timedelta(hours=8))


def action(data):
    if isinstance(data, str):
        try:
            data = json.loads(data)
        except (ValueError, RecursionError):
            return '动作未知'
    if not isinstance(data, dict):
        return '动作未知'
    data = data.get('params', data)
    if not isinstance(data, dict):
        return '动作未知'
    states = {'on': '开启', 'off': '关闭'}
    items = data.get('switches')
    labels = []
    for row in items if isinstance(items, list) else [data]:
        if not isinstance(row, dict):
            continue
        channel = row.get('outlet')
        label = states.get(str(row.get('switch')))
        if label and type(channel) is int and 0 <= channel < 4:
            labels.append(f'通道 {channel+1} {label}')
        elif label and channel is None:
            labels.append(label)
    return '、'.join(labels) or '动作未知'


def history(rows):
    if not isinstance(rows, list):
        return ['平台未返回可解析的操作记录']
    lines = []
    for row in rows[:30]:
        if not isinstance(row, dict):
            continue
        stamp = row.get('opsTime')
        when = '时间未知'
        if type(stamp) is int and 10**12 <= stamp < 10**13:
            when = datetime.fromtimestamp(stamp/1000, CST).strftime('%Y-%m-%d %H:%M:%S')
        lines.append(when+' · '+action(row.get('request')))
    return lines or ['本次未返回可显示的记录，无法据此判断设备是否运行过']


def timers(rows):
    if not isinstance(rows, list):
        return ['设备清单未提供定时字段，无法确认是否设有任务']
    lines = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        kind = row.get('coolkit_timer_type') or row.get('type')
        name = {'once':'单次','repeat':'重复','duration':'循环','delay':'延时'}.get(str(kind),'其他')
        enabled = row.get('enabled')
        status = '启用状态未知'
        if type(enabled) in (bool, int) and enabled in (0, 1):
            status = '已启用' if enabled else '已停用'
        at = str(row.get('at',''))
        if not re.fullmatch(r'[0-9* ,:/?+TZ.\-]{1,64}', at):
            at = '时间未知'
        op = action(row.get('do',row.get('startDo')))
        if 'endDo' in row:
            op += ' → '+action(row['endDo'])
        lines.append(' · '.join([name,status,at,op]))
    return lines or ['本次清单返回空任务列表' if not rows else '任务格式暂不支持']


def observe(auth, shared, unique):
    """Compare successive successful snapshots within this authorization only."""
    previous = auth.setdefault('observed', {})
    changes = auth.setdefault('changes', [])
    stamp = datetime.now(CST).strftime('%m-%d %H:%M:%S')
    for key, info in shared.items():
        ident = info.get('deviceid')
        if not ident:
            continue
        item = unique[key]
        old = previous.setdefault(ident, {})
        def record(kind, before, after):
            changes.insert(0, dict(time=stamp, name=item['name'], kind=kind,
                                   before=before, after=after))
            del changes[100:]
        if type(item['online']) is bool:
            now = '在线' if item['online'] else '离线'
            if 'state' in old and now != old['state']:
                record('在线状态', [old['state']], [now])
            old['state'] = now
        params = info.get('params')
        raw = params.get('timers') if isinstance(params, dict) else None
        if 'schedules' in item and isinstance(raw, list) and all(isinstance(t,dict) for t in raw):
            now = sorted(item['schedules'])
            if 'plans' in old and now != old['plans']:
                record('定时计划', old['plans'], now)
            old['plans'] = now
    return changes.copy()
