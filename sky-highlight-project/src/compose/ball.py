"""Detect the ball in band coords for source frames n117..n127 -> work/comp/ball.json (centre, radius)."""
import json, cv2, numpy as np
from .common import ROOT

def detect(n, ymin=1000, ymax=2100):
    im = cv2.imread(f"{ROOT}/work/plate_detect/f_{n:04d}.png")
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 2] > 140) & (hsv[..., 1] < 110)).astype(np.uint8)
    m[:ymin] = 0; m[ymax:] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((31, 31), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((21, 21), np.uint8))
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

def refine(n, c, r):
    im = cv2.imread(f"{ROOT}/work/plate_detect/f_{n:04d}.png").astype(np.int32)
    R = int(r * 2.2); x0, y0 = int(max(0, c[0] - R)), int(max(0, c[1] - R)); x1, y1 = int(min(2160, c[0] + R)), int(min(2160, c[1] + R))
    w = im[y0:y1, x0:x1]; B, G, Rr = w[..., 0], w[..., 1], w[..., 2]
    V = w.max(2)
    m = (((B - Rr) > -2) | (V > 150)) & (V > 70)
    m = m.astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((25, 25), np.uint8))
    nl, lab, st, cen = cv2.connectedComponentsWithStats(m)
    best = None
    for i in range(1, nl):
        d = np.hypot(cen[i][0] + x0 - c[0], cen[i][1] + y0 - c[1]); a = st[i, cv2.CC_STAT_AREA]
        sc = a - 20 * d
        if a > 2500 and (best is None or sc > best[0]): best = (sc, i)
    if best is None: return c, r
    x, y, ww, hh, a = st[best[1]]
    return [float(x0 + x + ww / 2), float(y0 + y + hh / 2)], float(max(ww, hh) / 2)

def run(ns=range(112, 128)):
    res = {}
    for n in ns:
        b = detect(n)
        if b:
            c, r = refine(n, b[1], b[2]) if n >= 117 else (b[1], b[2])
            res[n] = {"c": [float(c[0]), float(c[1])], "r": float(r), "bbox": [int(v) for v in b[3]], "edge": bool(b[4]), "score": float(b[0])}
        print(n, res.get(n))
    json.dump(res, open(f"{ROOT}/work/comp/ball.json", "w"), indent=1)
    return res
