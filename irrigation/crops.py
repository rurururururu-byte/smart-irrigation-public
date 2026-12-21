"""Joint crop and condition classifier on grouped PlantVillage data."""
import hashlib
import json
import sys
import random
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.preprocessing import StandardScaler

from .leaf import ROOT, features


def train(folder):
    folder.mkdir(exist_ok=True, parents=True)
    rows = json.loads((ROOT/'data/crop_sources.json').read_text())
    labels = list(dict.fromkeys(c+' · '+d for *_,c,d,t in rows))
    if any(len(set(r[i] for r in rows)) != len(rows) for i in (0,1,3)):
        raise ValueError('重复文件或叶片组')
    x,y,h = [],[],[]
    for name,group,url,sha,crop,disease,test in rows:
        p = folder/name
        if p.exists():
            b = p.read_bytes()
        else:
            if not url.startswith('https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/'):
                raise ValueError('无效数据源')
            with urlopen(url,timeout=30) as stream:
                b = stream.read()
        if hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()!=sha:
            raise ValueError(name+' 校验失败')
        if not p.exists():
            p.write_bytes(b)
        with Image.open(p) as im:
            x.append(features(im))
        y.append(labels.index(crop+' · '+disease))
        h.append(test)
    x,y,h = map(np.array,(x,y,h))
    scaler = StandardScaler().fit(x[~h])
    model = LogisticRegression(C=.05,class_weight='balanced',max_iter=2000).fit(scaler.transform(x[~h]),y[~h])
    pred = model.predict(scaler.transform(x[h]))
    crops = np.array([v.split(' · ')[0] for v in labels])
    gallery = sorted(p.name for p in (ROOT/"static/leaf-examples").glob("*.jpg"))
    random.Random(609).shuffle(gallery)
    return dict(gallery=gallery,labels=labels,mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                weights=model.coef_.tolist(),bias=model.intercept_.tolist(),
                confusion=confusion_matrix(y[h],pred,labels=range(len(labels))).tolist(),
                accuracy=float(np.mean(pred==y[h])),cropAccuracy=float(np.mean(crops[pred]==crops[y[h]])),
                train=int(sum(~h)),test=int(sum(h)),source='PlantVillage / Mohanty et al. / CC BY-SA 3.0')


if __name__=='__main__':
    result = train(Path(sys.argv[1]))
    (ROOT/'static/crop-model.json').write_text(json.dumps(result,ensure_ascii=False,allow_nan=False)+'\n')
    print(result['train'],result['test'],result['accuracy'],result['cropAccuracy'])
