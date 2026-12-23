"""Adapter for a commissioned HTTPS timer gateway, never a bare switch."""
import http.client
import json
from urllib.parse import quote
from fastapi import HTTPException


class ValveGateway:
    def __init__(self, host, zone, token):
        self.host = host
        self.path = '/api/v1/irrigation/' + quote(zone,safe='') + '/'
        self.token = token

    def start_timed(self, seconds, reason, key):
        return self._post('start', reason, key, durationSec=seconds)

    def stop(self, reason, key):
        return self._post('stop', reason, key)

    def _post(self, action, reason, key, **fields):
        conn = http.client.HTTPSConnection(self.host,timeout=4)
        try:
            body = json.dumps(dict(reason=reason,idempotencyKey=key,**fields))
            conn.request('POST', self.path+action, body, {
                'Content-Type':'application/json','Authorization':'Bearer '+self.token})
            response = conn.getresponse()
            reply = json.loads(response.read(65536))
            if response.status!=200 or reply['code']!=0 or reply['data']['accepted'] is not True:
                raise ValueError()
            data=reply['data']
            return {'code':0,'data':dict(accepted=True,confirmed=data.get('confirmed') is True,
                                        requestId=data['requestId'],end=data.get('end'))}
        except (OSError,http.client.HTTPException,ValueError,KeyError,TypeError,AttributeError):
            raise HTTPException(502,'网关未确认，请立即现场核查，不自动重发') from None
        finally:
            conn.close()
