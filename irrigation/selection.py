"""Select regularization on training leaves only; no gallery features are used."""
import json
import sys
import numpy as np
from sklearn.model_selection import StratifiedKFold
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import normalize
from .vision import ROOT


def select(vectors, rows):
    idx = [i for i,r in enumerate(rows) if not r[-1]]
    x = normalize(np.asarray(vectors)[idx]).round(6)
    y = np.asarray([rows[i][1].split(':::')[0] for i in idx])
    # Value correct decisions and penalize wrong calls more than abstentions.
    scores = []
    for c in (15,45,90,180):
        ok = bad = 0
        for fit,val in StratifiedKFold(4,shuffle=True,random_state=906).split(x,y):
            ref = x[fit]
            sim = ref@ref.T
            np.fill_diagonal(sim,-1)
            cutoff = np.quantile(sim.max(axis=1),.05)
            model = LogisticRegression(C=c,class_weight='balanced',max_iter=2000).fit(ref,y[fit])
            p = model.predict_proba(x[val])
            accepted = ((x[val]@ref.T).max(axis=1)>=cutoff)&(p.max(axis=1)>=.65)
            right = model.classes_[p.argmax(axis=1)]==y[val]
            ok += int((accepted & right).sum())
            bad += int((accepted & ~right).sum())
        scores.append(dict(C=c,correct=ok,wrong=bad,reject=len(idx)-ok-bad,utility=ok-2*bad))
    return scores


if __name__=='__main__':
    print(json.dumps(select(json.load(open(sys.argv[1])),json.loads((ROOT/'data/vision_sources.json').read_text())),indent=2))
