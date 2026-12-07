"""Subject tracking in band coords (2160x2160) on source plates n=38..140 -> work/comp/track.json.
isnet at 512px every STEP source frames, largest-blob-near-previous, then smoothing + per-output-frame interpolation."""
import os, sys, json
os.environ.setdefault("U2NET_HOME", "/home/user/genestjan/sky-highlight-project/models")
import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
from .common import ROOT, timing

def run(step=3, threads=2, force=False):
    out = f"{ROOT}/work/comp/track.json"
    if os.path.exists(out) and not force:
        return json.load(open(out))
    import onnxruntime as ort
    from rembg import new_session, remove
    so = ort.SessionOptions(); so.intra_op_num_threads = threads; so.inter_op_num_threads = 1
    sess = new_session("isnet-general-use", providers=["CPUExecutionProvider"], sess_options=so)
    tm = timing()
    ns = sorted({n for n, _ in tm["render"][:450]})
    ns = list(range(ns[0], ns[-1] + 1, step)) + ([ns[-1]] if (ns[-1] - ns[0]) % step else [])
    pts = {}
    prev = None
    for n in ns:
        im = cv2.imread(f"{ROOT}/work/plate/f_{n:04d}.png")
        sm = cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA)
        m = remove(cv2.cvtColor(sm, cv2.COLOR_BGR2RGB), session=sess, only_mask=True)
        m = np.array(m) > 128
        k = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        nl, lab, st, cen = cv2.connectedComponentsWithStats(k)
        best = None
        for i in range(1, nl):
            a = st[i, cv2.CC_STAT_AREA]
            if a < 60: continue
            c = cen[i] * 2160 / 512
            score = a - (0 if prev is None else 3.0 * np.hypot(*(c - prev)) / 4.2)
            if best is None or score > best[0]: best = (score, i, c, st[i])
        if best is None:
            pts[n] = None; continue
        _, i, c, s = best
        ys, xs = np.nonzero(lab == i)
        # use bbox centre (stable) weighted with centroid
        cx = (xs.min() + xs.max()) / 2 * 2160 / 512; cy = (ys.min() + ys.max()) / 2 * 2160 / 512
        prev = np.array([cx, cy]); pts[n] = [float(cx), float(cy), float(s[cv2.CC_STAT_AREA]) * (2160 / 512) ** 2]
        print(n, pts[n], flush=True)
    json.dump({"raw": {str(k): v for k, v in pts.items()}}, open(out + ".raw", "w"))
    return finalize(pts)

def finalize(pts, out=None):
    out = out or f"{ROOT}/work/comp/track.json"
    tm = timing()
    ks = sorted(k for k, v in pts.items() if v is not None)
    X = np.array([pts[k][0] for k in ks]); Y = np.array([pts[k][1] for k in ks])
    # median filter to reject outliers then strong low-pass (sigma in samples)
    from scipy.signal import medfilt
    X = medfilt(X, 5); Y = medfilt(Y, 5)
    Xs = gaussian_filter1d(X, 2.0, mode="nearest"); Ys = gaussian_filter1d(Y, 2.0, mode="nearest")
    per = []
    for f in range(450):
        n, t = tm["render"][f]; s = n + t
        per.append([float(np.interp(s, ks, Xs)), float(np.interp(s, ks, Ys))])
    res = {"source_n": ks, "x": Xs.tolist(), "y": Ys.tolist(), "frames": per}
    json.dump(res, open(out, "w"))
    return res
