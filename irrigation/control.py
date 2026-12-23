"""Local operator password and per-channel commissioning gate. Single worker."""
import hashlib
import hmac
import os
import time
from pathlib import Path
from fastapi import HTTPException

KEY = Path.home()/'.smart-irrigation'/'operator.key'
# Empty until the school confirms wiring, authority and independent shutoff.
# Keys are (device ID, one-based channel), values are verified load names.
APPROVED = {}
failures = []


def derive(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600000)


def password_check(password, setup=False):
    if type(password) is not str or not 10 <= len(password.strip()) or len(password)>128:
        raise HTTPException(400, '请使用 10 至 128 位独立密码')
    try:
        if setup:
            KEY.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            salt = os.urandom(16)
            with os.fdopen(os.open(KEY, os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600), 'wb') as f:
                f.write(salt + derive(password, salt))
            return
        now = time.monotonic()
        failures[:] = [t for t in failures if now-t < 300]
        if len(failures) >= 5:
            raise HTTPException(429, '尝试过多，请稍后再试（最多 5 分钟）')
        saved = KEY.read_bytes()
        if len(saved)!=48 or not hmac.compare_digest(saved[16:],derive(password,saved[:16])):
            failures.append(now)
            raise HTTPException(403,'控制密码错误')
        failures.clear()
    except FileExistsError:
        raise HTTPException(409,'已设置控制密码，请刷新页面')
    except OSError:
        raise HTTPException(503,'无法访问本机控制密码文件')


def state(rows, ident, channel):
    for row in rows:
        info = row.get('itemData') or {}
        if str(row.get('itemType'))!='2' or info.get('deviceid')!=ident:
            continue
        if info.get('online') is not True or str((info.get('extra') or {}).get('uiid') or info.get('uiid'))!='138':
            break
        for item in (info.get('params') or {}).get('switches') or []:
            if item.get('outlet') == channel-1 and item.get('switch') in ('on','off'):
                return item['switch']
    raise HTTPException(409,'设备离线或状态无法确认，未下发')


def execute(data, targets, read, send):
    channel, ref, desired = data.get('channel'), data.get('ref'), data.get('desired')
    ident = targets.get(ref) if isinstance(ref,str) else None
    if not ident or type(channel)!=int or not 1<=channel<=4 or desired not in ('on','off'):
        raise HTTPException(400,'请刷新设备并选择有效通道')
    if not APPROVED.get((ident,channel)) or data.get('confirm') is not True:
        raise HTTPException(403,'现场控制未开放')
    password_check(data.get('password'))
    if state(read(),ident,channel)==desired:
        raise HTTPException(409,'状态已变化，请刷新，未下发')
    try:
        send({'type':1,'id':ident,'params':{'switches':[{'outlet':channel-1,'switch':desired}]}})
        time.sleep(1)
        if state(read(),ident,channel)==desired:
            return {'message':'云端开关状态已核对，请确认现场情况'}
    except HTTPException:
        pass
    raise HTTPException(502,'无法确认执行结果，请立即核对现场，系统不会重发')
