"""Read-only presentation of shared devices. Never forward raw cloud records."""
import re
from urllib.parse import urlencode
from fastapi import HTTPException

FIELDS = {
    'currentTemperature':'温度', 'temperature':'温度', 'currentHumidity':'湿度',
    'humidity':'湿度', 'soilMoisture':'土壤湿度', 'soilTemperature':'土壤温度',
    'ph':'pH', 'pH':'pH', 'ec':'电导率', 'power':'功率', 'voltage':'电压',
    'current':'电流', 'energy':'电量', 'totalPower':'累计电量', 'dayKwh':'日用电量',
    'monthKwh':'月用电量', 'battery':'电池电量', 'illumination':'光照',
    'CO2':'二氧化碳', 'co2':'二氧化碳',
}

def clean(value):
    if type(value) in (str, int) and re.fullmatch(r'[\w .()+/\-]{1,48}', str(value)):
        return str(value)
    return ''

def describe(info, read=None):
    extra=info.get('extra') or {}
    if not isinstance(extra,dict):
        extra={}
    params=info.get('params')
    params=params.copy() if isinstance(params,dict) else {}
    meta={}
    for label,value in [('品牌',info.get('brandName')),('型号',info.get('productModel') or extra.get('model')),
                        ('UIID',extra.get('uiid') or info.get('uiid')),('固件',params.get('fwVersion'))]:
        if clean(value):
            meta[label]=clean(value)
    output={'meta':meta,'values':{},'check':'仅查看清单','source':'清单快照，时间未知'}
    if meta.get('UIID') == '260' or meta.get('型号') == 'CAM-B1P' or '摄像' in str(info.get('name')) or 'camera' in str(info.get('name')).lower():
        output['check']='仅设备资料，未请求画面或音频'
        return output
    if info.get('online') is False:
        output['source']='离线 · 云端留存值，非当前状态'
    switch='switches' if 'switches' in params else 'switch'
    if read and info.get('name')=='示例探头' and info.get('online') is True and info.get('deviceid'):
        keys=[switch]+[k for k in FIELDS if k in params]
        path='/v2/device/thing/status?'+urlencode(dict(type=1,id=info['deviceid'],params='|'.join(keys)))
        try:
            result=read(path).get('params')
            got={k:result[k] for k in keys if isinstance(result,dict) and k in result}
            if got:
                params=got
                output.update(check='状态接口返回字段 · '+', '.join(got),source='本次云端查询，未验证现场执行')
            else:
                output['check']='状态接口未返回所查字段'
        except HTTPException as e:
            output['check']='状态查询失败，保留清单快照（'+str(e.status_code)+'）'
    values=output['values']
    states={'on':'开','off':'关'}
    if str(params.get('switch')) in states:
        values['单路开关']=states[params['switch']]
    if isinstance(params.get('switches'),list):
        for item in params['switches']:
            if isinstance(item,dict) and type(item.get('outlet')) is int and 0<=item['outlet']<128:
                values['通道 '+str(item['outlet']+1)]=states.get(str(item.get('switch')),'未知')
    for k,label in FIELDS.items():
        v=str(params.get(k))
        if re.fullmatch(r'-?\d{1,12}(?:\.\d{1,8})?',v):
            values[label+' ('+k+')']=v
    return output
