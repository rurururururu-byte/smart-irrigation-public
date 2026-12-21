"""Export held-out reference features for scoring only, never for gradient updates."""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def export(path):
    vectors = np.array(json.loads(Path(path).read_text()))
    rows = json.loads((ROOT/'data/vision_sources.json').read_text())
    labels = json.loads((ROOT/'static/vision/head.json').read_text())['labels']
    assert vectors.shape == (len(rows),256)
    held = {row[2]:(row,v) for row,v in zip(rows,vectors) if row[-1]}
    folder = ROOT/'static/leaf-examples'
    result = {}
    for line in (folder/'sources.txt').read_text().splitlines():
        if '.jpg https://' not in line:
            continue
        name,url = line.split(' ',1)
        row,v = held.pop(url)
        b = (folder/name).read_bytes()
        assert hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()==row[3]
        result[name] = dict(label=labels.index(row[4]+' · '+row[5]),
                            hash=hashlib.sha256(b).hexdigest(),
                            vec=(v/np.linalg.norm(v)).round(7).tolist())
    assert not held and len(result)==125
    (ROOT/'static/vision/holdout.json').write_text(json.dumps(result,separators=(',',':'))+'\n')


if __name__=='__main__':
    export(sys.argv[1])
