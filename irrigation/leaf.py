"""PlantVillage subset, CC BY-SA 3.0. Train locally, publish only model and source index."""
import hashlib
import json
from pathlib import Path
import sys
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageOps
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
LABELS = ['健康','早疫病','晚疫病']


def features(image):
    a = np.asarray(ImageOps.exif_transpose(image).convert('RGB').resize((256,256)),dtype=float)
    a = a[32:224,32:224]
    r,g,b = a.transpose(2,0,1)
    out = []
    for x in [r,g,b,g-r,g-b,r-b,2*g-r-b,np.abs(np.diff(g,axis=0)),np.abs(np.diff(g,axis=1))]:
        out.extend([x.mean(),x.std()])
        out.extend(np.bincount(np.clip(x.astype(int)//16+8,0,23).ravel(),minlength=24)/x.size)
    return out


def train(folder):
    folder.mkdir(parents=True,exist_ok=True)
    records = json.loads((ROOT/'data/leaf_sources.json').read_text())
    x,y,hold,groups,seen = [],[],[],set(),set()
    for name,group,url,sha in records:
        path = folder/name
        if not path.exists():
            if not url.startswith('https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/'):
                raise ValueError('未知数据源')
            with urlopen(url,timeout=30) as response:
                content = response.read()
        else:
            content = path.read_bytes()
        if hashlib.sha1(b'blob %d\0'%len(content)+content).hexdigest()!=sha:
            raise ValueError(name+' 文件校验失败')
        if group in groups or sha in seen:
            raise ValueError('重复叶片或图像')
        groups.add(group)
        seen.add(sha)
        if not path.exists():
            path.write_bytes(content)
        with Image.open(path) as im:
            x.append(features(im))
        y.append(int(name[0]))
        hold.append(int(path.stem.split('-')[1])>=80)
    x,y,h = map(np.asarray,(x,y,hold))
    scale = StandardScaler().fit(x[~h])
    model = LogisticRegression(C=.05,max_iter=2000).fit(scale.transform(x[~h]),y[~h])
    pred = model.predict(scale.transform(x[h]))
    matrix = confusion_matrix(y[h],pred).tolist()
    return dict(labels=LABELS,mean=scale.mean_.tolist(),scale=scale.scale_.tolist(),
                weights=model.coef_.tolist(),bias=model.intercept_.tolist(),confusion=matrix,
                train=int(sum(~h)),test=int(sum(h)),accuracy=float((pred==y[h]).mean()),
                source='PlantVillage / Mohanty et al. / CC BY-SA 3.0')


if __name__=='__main__':
    result = train(Path(sys.argv[1]))
    print(result['confusion'],result['accuracy'])
    (ROOT/'static/leaf-model.json').write_text(json.dumps(result,ensure_ascii=False,allow_nan=False)+'\n')
