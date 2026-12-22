"""Teaching rule for paired, synchronous VWC measurements (fractions, not %RH)."""
from math import isfinite


class Drift:
    def __init__(self):
        self.window = []
        self.alarm = False
        self.clean = 0

    def check(self, value, reference, valid):
        if not valid or reference is None or not isfinite(reference) or not 0 <= reference <= 1:
            self.window.clear()
            self.clean = 0
            return None, '参考不可用'
        delta = round(value-reference, 8)
        if self.alarm:
            self.clean = self.clean+1 if abs(delta) <= .003 else 0
            if self.clean < 2:
                return delta, '恢复观察' if self.clean else '疑似漂移'
            self.alarm = False
            self.clean = 0
        if abs(delta) < .005:
            self.window.clear()
            return delta, '有效'
        if self.window and self.window[-1]*delta < 0:
            self.window.clear()
        self.window = self.window[-2:] + [delta]
        if len(self.window) == 3:
            a,b,c = map(abs,self.window)
            if b > a and c > b and round(c-a,8) >= .004:
                self.alarm = True
                self.window.clear()
                return delta, '疑似漂移'
            return delta, '持续偏差'
        return delta, '偏差待核'
