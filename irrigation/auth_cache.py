"""Browser-bound, single-user OAuth cache outside the web root."""
import json
import os
import time
import tempfile
from pathlib import Path
from cryptography.fernet import Fernet, InvalidToken

TTL = 90 * 86400
FILE = Path.home()/'.smart-irrigation'/'ewelink.enc'
FIELDS = ('app','secret','at','rt','expiry','region','until')


def save(auth):
    if not auth.get('until'):
        return
    payload = json.dumps({k:auth[k] for k in FIELDS}).encode()
    encrypted = Fernet(auth['sid'].encode()).encrypt(payload)
    FILE.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=FILE.parent,delete=False) as out:
        tmp = Path(out.name)
        try:
            out.write(encrypted)
            out.flush()
            os.fsync(out.fileno())
            os.replace(tmp,FILE)
        finally:
            tmp.unlink(missing_ok=True)


def restore(sid):
    if not isinstance(sid,str) or len(sid)!=44:
        return {}
    try:
        key = Fernet(sid.encode('ascii'))
        data = json.loads(key.decrypt(FILE.read_bytes()))
        if data['until']>time.time():
            return dict(data,sid=sid)
        remove()
    except (InvalidToken,ValueError,KeyError,TypeError,FileNotFoundError):
        pass
    return {}


def remove():
    FILE.unlink(missing_ok=True)
