"""Detect the ball in band coords for source frames n117..n127 -> work/comp/ball.json (centre, radius)."""
import json, cv2, numpy as np
from .common import ROOT

def detect(n, ymin=1000, ymax=2100):
    im = cv2.imread(f"{ROOT}/work/plate/f_{n:04d}.png")
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 2] > 140) & (hsv[..., 1] < 110)).astype(np.uint8)
    m[:ymin] = 0; m[ymax:] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((15, 15), np.uint8))
    nl, lab, st, cen = cv2.connectedComponentsWithStats(m)
    best = None
    for i in range(1, nl):
        x, y, w, h, a = st[i]
        if a < 3000 or a > 40000: continue
        circ = a / (np.pi * (max(w, h) / 2) ** 2)
        asp = min(w, h) / max(w, h)
        edge = x <= 2 or x + w >= 2158
        score = circ * asp * (0.6 if edge else 1)
        if best is None or score > best[0]: best = (score, cen[i], max(w, h) / 2, (x, y, w, h), edge)
    return best

def run(ns=range(112, 128)):
    res = {}
    for n in ns:
        b = detect(n)
        if b: res[n] = {"c": [float(b[1][0]), float(b[1][1])], "r": float(b[2]), "bbox": [int(v) for v in b[3]], "edge": bool(b[4]), "score": float(b[0])}
        print(n, res.get(n))
    json.dump(res, open(f"{ROOT}/work/comp/ball.json", "w"), indent=1)
    return res
