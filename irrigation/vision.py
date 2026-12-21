"""Frozen MobileNet features. Determine novelty cutoff from training data only."""
import json
import sys
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.preprocessing import normalize

ROOT = Path(__file__).resolve().parents[1]


def fit(x, y):
    similarity = x @ x.T
    np.fill_diagonal(similarity,-1)
    cutoff = float(np.quantile(similarity.max(axis=1),.05))
    clf = LogisticRegression(C=90,class_weight='balanced',max_iter=2000).fit(x,y)
    return cutoff,clf


def train(vectors):
    rows = json.loads((ROOT/'data/vision_sources.json').read_text())
    assert len(set(r[1] for r in rows))==len(rows)==len(set(r[3] for r in rows))
    base = json.loads((ROOT/'static/crop-model.json').read_text())
    labels = base['labels']
    x = normalize(np.asarray(json.loads(Path(vectors).read_text())))
    assert x.shape==(len(rows),256)
    y = np.array([labels.index(c+' · '+d) for *_,c,d,t in rows])
    test = np.array([r[-1] for r in rows])
    ref = x[~test].round(6)
    cutoff,clf = fit(ref,y[~test])
    p = clf.predict_proba(x[test])
    accepted = ((x[test]@ref.T).max(axis=1)>=cutoff) & (p.max(axis=1)>=.65)
    pred = p.argmax(axis=1)
    matrix = confusion_matrix(y[test],np.where(accepted,pred,len(labels)),labels=range(len(labels)+1))[:-1]
    print('total, accepted, correct accepted, forced-choice correct, cutoff:',sum(test),sum(accepted),sum(accepted & (pred==y[test])),sum(pred==y[test]),cutoff)
    return dict(labels=labels,gallery=base['gallery'],scale=1,weights=clf.coef_.round(8).tolist(),
                bias=clf.intercept_.tolist(),references=ref.tolist(),cutoff=cutoff,minimum=.65,
                regularizationC=90,train=len(ref),test=int(sum(test)),confusion=matrix.tolist())


if __name__=='__main__':
    model = train(sys.argv[1])
    (ROOT/'static/vision/head.json').write_text(json.dumps(model,ensure_ascii=False,separators=(',',':'))+'\n')
