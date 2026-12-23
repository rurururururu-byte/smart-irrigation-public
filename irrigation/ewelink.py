"""Single-user loopback OAuth. Browser-bound encrypted persistence."""
import base64
from .inspection import describe
from . import control, auth_cache
from .activity import history, timers, observe
import hmac
import json
import secrets
import time
from threading import Lock
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request as HttpRequest, HTTPRedirectHandler, build_opener

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, JSONResponse

ORIGIN = 'http://127.0.0.1:8055'
CALLBACK = ORIGIN + '/api/ewelink/callback'
HOSTS = {r: f'https://{r}-apia.coolkit.' + ('cn' if r == 'cn' else 'cc')
         for r in ('cn', 'as', 'eu', 'us')}
lock = Lock()
pending = {}
session = {}


def local(request: Request):
    if (request.headers.get('host') != '127.0.0.1:8055' or request.client.host != '127.0.0.1'
            or (request.method == 'POST' and request.headers.get('origin') != ORIGIN)):
        raise HTTPException(403, '请通过本机 127.0.0.1:8055 访问')


cloud = APIRouter(prefix='/api/ewelink', dependencies=[Depends(local)])


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def sign(secret, data):
    return base64.b64encode(hmac.digest(secret.encode(), data, 'sha256')).decode()


@cloud.post('/login')
async def login(request: Request):
    data = await request.json()
    app, secret = (str(data.get(k, '')).strip() for k in ('app', 'secret'))
    if not app or not secret or not app.isalnum() or not app.isascii():
        raise HTTPException(400, '请检查 APPID 和 APP SECRET')
    state, browser = secrets.token_hex(16), secrets.token_hex(24)
    seq = str(int(time.time()*1000))
    pending.clear()
    pending[state] = (browser, time.monotonic()+600, app, secret, data.get("remember") is True)
    params = dict(clientId=app, seq=seq, state=state, nonce=secrets.token_hex(4),
                  authorization=sign(secret, f'{app}_{seq}'.encode()), redirectUrl=CALLBACK,
                  grantType='authorization_code', showQRCode='false')
    from fastapi.responses import JSONResponse
    response = JSONResponse({'url': 'https://c2ccdn.coolkit.cc/oauth/index.html?' + urlencode(params)}, headers={'Cache-Control':'no-store'})
    response.set_cookie('ew_flow', browser, max_age=600, httponly=True, samesite='lax')
    return response


def call(auth, path, body=None):
    stage = {'/v2/family':'读取家庭', '/v2/user/oauth/token':'换取令牌', '/v2/user/refresh':'刷新令牌'}.get(path, '读取设备列表')
    if path.startswith('/v2/device/history?'):
        stage = '读取操作记录'
    raw = json.dumps(body, separators=(',', ':')).encode() if body is not None else None
    write_switch = path == '/v2/device/thing/status' and body is not None
    authorization = 'Sign '+sign(auth['secret'], raw) if raw and not write_switch else 'Bearer '+auth['at']
    headers = {'X-CK-Appid':auth['app'], 'Authorization':authorization, 'Content-Type':'application/json'}
    try:
        with build_opener(NoRedirect()).open(HttpRequest(HOSTS[auth['region']]+path, raw, headers), timeout=8) as result:
            reply = json.load(result)
    except HTTPError as exc:
        raise HTTPException(502, f'{stage}失败，HTTP {exc.code}') from None
    except (OSError, ValueError):
        raise HTTPException(502, stage+'失败，请检查网络后重试') from None
    if write_switch and isinstance(reply, dict) and reply.get('error') == 0:
        return {}
    if not isinstance(reply, dict) or reply.get('error') != 0 or not isinstance(reply.get('data'), dict):
        code = reply.get('error') if isinstance(reply, dict) else None
        raise HTTPException(502, f'{stage}失败（{auth["region"]} 区），平台错误码 '+(str(code) if type(code) is int else '未知'))
    return reply['data']


def tokens(auth, data):
    at, rt = data.get('at') or data.get('accessToken'), data.get('rt') or data.get('refreshToken')
    if not at or not rt:
        raise HTTPException(502, '未取得完整令牌，请重新授权')
    expiry = float(data.get('atExpiredTime') or time.time()+float(data.get('expire') or 2592000))
    auth.update(at=at, rt=rt, expiry=expiry/1000 if expiry>1e11 else expiry)


@cloud.get('/callback')
def callback(request: Request, state: str='', region: str='', code: str=''):
    def back(error=''):
        return RedirectResponse('/cloud.html?'+urlencode({'error':error}),303,
                                headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
    with lock:
        flow = pending.get(state)
        if not flow or flow[0] != request.cookies.get('ew_flow') or flow[1]<time.monotonic():
            return back('授权请求已失效，请在同一浏览器重新发起')
        pending.pop(state, None)
        if region not in HOSTS or not code:
            return back('未取得授权码或区域无效')
        auth = dict(app=flow[2], secret=flow[3], region=region, sid=auth_cache.Fernet.generate_key().decode())
        if flow[4]:
            auth["until"]=time.time()+auth_cache.TTL
        try:
            tokens(auth, call(auth, '/v2/user/oauth/token', dict(redirectUrl=CALLBACK, code=code, grantType='authorization_code')))
        except HTTPException as exc:
            return back(exc.detail)
        try:
            if flow[4]:
                auth_cache.save(auth)
            else:
                auth_cache.remove()
        except OSError:
            return back('本机授权缓存写入失败，请检查目录权限')
        session.clear()
        session.update(auth)
        response = back()
        response.delete_cookie('ew_sid',path='/')
        response.set_cookie('ew_sid', auth['sid'], httponly=True, samesite='strict',
                            path='/api/ewelink',max_age=auth_cache.TTL if flow[4] else None)
        response.delete_cookie('ew_flow')
        return response


def authorize(request, refresh=True):
    # Call only under lock. Never contact the platform for an unmatched browser.
    sid=request.cookies.get('ew_sid')
    try:
        if not session:
            session.update(auth_cache.restore(sid))
        if not session or sid!=session['sid']:
            raise HTTPException(401,'尚未授权')
        if session.get('until',float('inf'))<=time.time():
            auth_cache.remove()
            session.clear()
            raise HTTPException(401,'本机授权已过期')
        if refresh and time.time()+300>=session['expiry']:
            tokens(session,call(session,'/v2/user/refresh',{'rt':session['rt']}))
            session['dirty']=True
        if refresh and session.get('dirty'):
            auth_cache.save(session)
            session.pop('dirty',None)
    except OSError:
        raise HTTPException(503,'无法访问本机授权缓存，请检查目录权限') from None


@cloud.post('/devices')
def devices(request: Request):
    with lock:
        authorize(request)
        rows = list_things(session)
        warnings = []
        families = []
        try:
            data = call(session, '/v2/family')
            entries = data.get('familyList')
            if not isinstance(entries, list):
                raise HTTPException(502, '无法解析家庭列表')
            for entry in entries:
                fid = entry.get('id') or entry.get('familyid')
                if not fid:
                    warnings.append('有家庭缺少标识，已跳过')
                    continue
                name = entry.get('name') or '未命名家庭'
                try:
                    time.sleep(1)
                    things = list_things(session, fid)
                    families.append(dict(name=name, rooms=len(entry.get('roomList') or []), count=len(things)))
                    rows.extend(things)
                except HTTPException as exc:
                    warnings.append(name+'：'+exc.detail)
        except HTTPException as exc:
            warnings.append(exc.detail)
        unique = {}
        shared = {}
        for item in rows:
            info = item.get('itemData') or {}
            kind = str(item.get('itemType'))
            ident = info.get('deviceid') or info.get('groupid') or info.get('id')
            key = (kind,ident) if ident else ('unknown',len(unique))
            if kind == "2":
                shared[key] = info
            unique[key] = dict(name=info.get('name') or '未命名条目', online=info.get('online'),
                               kind={'1':'自有','2':'共享','3':'群组'}.get(kind,'其他'))
        known = {ident:ref for ref,ident in session.get("targets",{}).items()}
        targets = {}
        for key, info in shared.items():
            if not any(info.get(k) for k in ('params','extra','brandName','productModel','uiid')):
                continue
            detail = describe(info)
            unique[key]['inspection'] = detail
            if detail['meta'].get('UIID') == '138' and info.get('deviceid'):
                ref = known.get(info['deviceid']) or secrets.token_urlsafe(16)
                targets[ref] = info['deviceid']
                unique[key]['ref'] = ref
                unique[key]['approved'] = {str(n):control.APPROVED[(info['deviceid'],n)] for n in range(1,5)
                    if info.get('online') is True and control.APPROVED.get((info['deviceid'],n))}
                params = info.get('params')
                unique[key]['schedules'] = timers(params.get('timers') if isinstance(params, dict) else None)
        session['targets'] = targets
        changes = observe(session, shared, unique)
        return dict(changes=changes, passwordReady=control.KEY.is_file(),region=session['region'], families=families, rows=list(unique.values()), warnings=warnings)


@cloud.post('/history')
def switch_history(request: Request, data: dict):
    with lock:
        authorize(request)
        ref = data.get('ref')
        ident = session.get('targets', {}).get(ref) if isinstance(ref, str) else None
        if not ident:
            raise HTTPException(400, '请刷新设备后重试')
        path = '/v2/device/history?' + urlencode(dict(deviceid=ident, num=30))
        result = call(session, path)
        return JSONResponse({'lines': history(result.get('histories'))}, headers={'Cache-Control':'no-store'})


def list_things(auth, family=None):
    params = {'num':30}
    if family:
        params['familyid'] = family
    items = []
    cursors = set()
    for _ in range(100):
        page = call(auth, '/v2/device/thing?'+urlencode(params))
        batch = page.get('thingList')
        if not isinstance(batch, list):
            raise HTTPException(502, '无法解析设备清单')
        items.extend(batch)
        total = page.get('total')
        if isinstance(total, int) and len(items)>=total:
            return items
        if total is None and len(batch)<30:
            return items
        cursor = batch[-1].get('index') if batch else None
        if cursor is None or cursor in cursors:
            raise HTTPException(502, '设备分页不完整，请重试')
        cursors.add(cursor)
        params['beginIndex'] = cursor
        time.sleep(1)
    raise HTTPException(502, '设备分页超出范围')


@cloud.post('/logout')
def logout(request: Request):
    with lock:
        try:
            authorize(request,refresh=False)
            auth_cache.remove()
            session.clear()
            pending.clear()
        except HTTPException as exc:
            if exc.status_code!=401:
                raise
        except OSError:
            raise HTTPException(503,'无法删除本机授权缓存，请检查目录权限') from None
    response=JSONResponse({'ok':True},headers={'Cache-Control':'no-store'})
    response.delete_cookie('ew_sid',path='/api/ewelink')
    response.delete_cookie('ew_sid',path='/')
    response.delete_cookie('ew_flow')
    return response


@cloud.post('/operator')
def operator(request: Request, data: dict):
    with lock:
        authorize(request)
        mode = data.get('mode')
        if mode in ('setup','verify'):
            control.password_check(data.get('password'), mode=='setup')
            return {'message':'控制密码已设置' if mode=='setup' else '密码验证通过，未操作设备'}
        if mode != 'switch':
            raise HTTPException(400,'未知操作')
        return control.execute(data, session.get('targets',{}), lambda:list_things(session),
                               lambda body:call(session,'/v2/device/thing/status',body))
