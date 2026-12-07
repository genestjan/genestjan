#!/usr/bin/env python
"""RIFE (Practical-RIFE v4.25) arbitrary-timestep interpolation on CPU.

CLI:  python src/rife_interp.py A.png B.png 0.25 0.5 0.75 --out-dir DIR [--prefix p] [--down 1.5] [--flow-scale 0.5]
  writes DIR/<prefix>_t0.250.png etc.
--down        resize both inputs by 1/down before inference; outputs are at the reduced size.
--flow-scale  RIFE's internal flow scale (<1 = flow estimated at lower res, warp still full res).
API: load_model(), interp(model, imgA_bgr_uint8, imgB_bgr_uint8, [t...]) -> list of BGR uint8
"""
import os, sys, argparse, time
import numpy as np, cv2, torch
import torch.nn.functional as F

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models", "Practical-RIFE")
ROOT = os.path.abspath(ROOT)

def load_model():
    sys.path.insert(0, ROOT)
    cwd = os.getcwd(); os.chdir(ROOT)  # imports use relative package paths
    try:
        from train_log.RIFE_HDv3 import Model
        m = Model(); m.load_model(os.path.join(ROOT, "train_log"), -1); m.eval()
    finally:
        os.chdir(cwd)
    return m

def _to_t(img):
    return torch.from_numpy(img[:, :, ::-1].copy()).permute(2, 0, 1).float().div(255.0).unsqueeze(0)

@torch.no_grad()
def interp(model, a, b, ts, flow_scale=1.0):
    h, w = a.shape[:2]
    tmp = max(128, int(128 / flow_scale))
    ph, pw = ((h - 1) // tmp + 1) * tmp, ((w - 1) // tmp + 1) * tmp
    pad = (0, pw - w, 0, ph - h)
    i0 = F.pad(_to_t(a), pad); i1 = F.pad(_to_t(b), pad)
    out = []
    for t in ts:
        o = model.inference(i0, i1, float(t), flow_scale)[0, :, :h, :w]
        o = (o.clamp(0, 1) * 255.0 + 0.5).byte().permute(1, 2, 0).numpy()[:, :, ::-1]
        out.append(np.ascontiguousarray(o))
    return out

def read(p, down=1.0):
    im = cv2.imread(p, cv2.IMREAD_COLOR)
    if im is None: raise FileNotFoundError(p)
    if down != 1.0:
        im = cv2.resize(im, (round(im.shape[1] / down), round(im.shape[0] / down)), interpolation=cv2.INTER_AREA)
    return im

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("a"); ap.add_argument("b"); ap.add_argument("t", type=float, nargs="+")
    ap.add_argument("--out-dir", required=True); ap.add_argument("--prefix", default="rife")
    ap.add_argument("--down", type=float, default=1.0); ap.add_argument("--flow-scale", type=float, default=1.0)
    ap.add_argument("--threads", type=int, default=0)
    A = ap.parse_args()
    if A.threads: torch.set_num_threads(A.threads)
    os.makedirs(A.out_dir, exist_ok=True)
    m = load_model()
    a, b = read(A.a, A.down), read(A.b, A.down)
    t0 = time.time()
    for t, o in zip(A.t, interp(m, a, b, A.t, A.flow_scale)):
        cv2.imwrite(os.path.join(A.out_dir, f"{A.prefix}_t{t:.3f}.png"), o)
    print(f"{len(A.t)} frames {a.shape[1]}x{a.shape[0]} in {time.time()-t0:.1f}s")

if __name__ == "__main__":
    main()
