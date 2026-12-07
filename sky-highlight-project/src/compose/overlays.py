"""Remotion overlay sequences (straight-alpha PNG) -> premultiplied float32 (BGR*a, a)."""
import glob, os, re, cv2, numpy as np
from .common import ROOT

class Seq:
    def __init__(self, name, root=None):
        d = f"{root or ROOT + '/work/comp/ov'}/{name}"
        self.files = {}
        for p in glob.glob(d + "/element-*.png"):
            self.files[int(re.search(r"element-(\d+)\.png", p).group(1))] = p
        self.keys = sorted(self.files); self.cache = {}

    def __bool__(self): return bool(self.files)

    def get(self, f, hold=True):
        if not self.files: return None
        if f not in self.files:
            if not hold: return None
            f = self.keys[0] if f < self.keys[0] else self.keys[-1] if f > self.keys[-1] else max(k for k in self.keys if k <= f)
        if f not in self.cache:
            if len(self.cache) > 6: self.cache.pop(next(iter(self.cache)))
            im = cv2.imread(self.files[f], cv2.IMREAD_UNCHANGED).astype(np.float32)
            a = im[..., 3:] / 255.0
            self.cache[f] = np.concatenate([im[..., :3] * a, a], 2)
        return self.cache[f]

def over(dst, pm, tx=0.0, ty=0.0):
    """dst float32 BGR (0..255); pm premultiplied BGRA. optional integer-ish translate (shake)."""
    if pm is None: return dst
    if tx or ty:
        M = np.float32([[1, 0, tx], [0, 1, ty]])
        pm = cv2.warpAffine(pm, M, (pm.shape[1], pm.shape[0]), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return pm[..., :3] + dst * (1 - pm[..., 3:])
