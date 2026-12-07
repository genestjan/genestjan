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
        prev = np.array([cx, cy]); k_ = 2160 / 512
        mx, my = float(xs.mean() * k_), float(ys.mean() * k_)   # mask centroid (torso-weighted, less arm-jitter)
        pts[n] = [mx, my, float(s[cv2.CC_STAT_AREA]) * k_ ** 2, float(xs.min() * k_), float(ys.min() * k_), float(xs.max() * k_), float(ys.max() * k_)]
        print(n, pts[n], flush=True)
    json.dump({"raw": {str(k): v for k, v in pts.items()}}, open(out + ".raw", "w"))
    return finalize(pts)

SIGMA_F = 24.0
def finalize(pts, out=None):
    out = out or f"{ROOT}/work/comp/track.json"
    tm = timing()
    ks = sorted(k for k, v in pts.items() if v is not None)
    X = np.array([pts[k][0] for k in ks]); Y = np.array([pts[k][1] for k in ks])
    # median filter to reject outliers then strong low-pass (sigma in samples)
    from scipy.signal import medfilt
    T = np.array([[pts[k][3], pts[k][4], pts[k][5], pts[k][6]] for k in ks])
    X = medfilt(X, 5); Y = medfilt(Y, 5)
    per = []
    # interpolate to output-frame time, then strong low-pass in OUTPUT frames (sigma ~ 0.4 s)
    S = np.array([tm["render"][f][0] + tm["render"][f][1] for f in range(450)])
    cols = [np.interp(S, ks, v) for v in (X, Y, T[:, 0], T[:, 1], T[:, 2], T[:, 3])]
    sm = [gaussian_filter1d(c, SIGMA_F, mode="nearest") for c in cols]
    per = [[float(sm[0][f]), float(sm[1][f])] for f in range(450)]
    ext = [[float(sm[2][f]), float(sm[3][f]), float(sm[4][f]), float(sm[5][f])] for f in range(450)]  # head/feet extents
    res = {"source_n": ks, "frames": per, "bbox_frames": ext}
    json.dump(res, open(out, "w"))
    return res
