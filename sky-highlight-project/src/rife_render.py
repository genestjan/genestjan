#!/usr/bin/env python
"""Render output frames 0..449 from work/timing.json: real frames copied, fractional ones via RIFE v4.25.
Output: work/rife_full/out_%04d.png (f = OUTPUT frame). Resumable (skips existing). Model loaded once; timesteps batched per source pair.
Order: backswing region (f300-359) first so it can be QA'd early, then the rest by f."""
import os, sys, json, time, shutil, collections
import cv2, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rife_interp as R
torch.set_num_threads(4)
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "work", "rife_full"); os.makedirs(OUT, exist_ok=True)
render = json.load(open(os.path.join(ROOT, "work", "timing.json")))["render"]
op = lambda f: os.path.join(OUT, f"out_{f:04d}.png")
plate = lambda n: os.path.join(ROOT, "work", "plate", f"f_{n:04d}.png")
log = lambda *a: print(time.strftime("%H:%M:%S"), *a, flush=True)
todo = collections.OrderedDict()
for f, (n, t) in enumerate(render):
    if os.path.exists(op(f)): continue
    if t == 0: shutil.copyfile(plate(n), op(f))
    else: todo.setdefault(n, []).append((f, t))
keyf = lambda kv: (0 if any(300 <= f < 360 for f, _ in kv[1]) else 1, kv[1][0][0])
pairs = sorted(todo.items(), key=keyf)
total = sum(len(v) for _, v in pairs); done = 0
log(f"real frames ready; {total} RIFE frames to render in {len(pairs)} pairs")
m = R.load_model(); t_start = time.time()
for n, items in pairs:
    a, b = R.read(plate(n)), R.read(plate(n + 1))
    outs = R.interp(m, a, b, [t for _, t in items])
    for (f, t), o in zip(items, outs):
        tmp = op(f) + ".tmp.png"; cv2.imwrite(tmp, o); os.replace(tmp, op(f))   # atomic: resume never sees partial files
    done += len(items); el = time.time() - t_start
    log(f"pair n{n} -> f{[f for f,_ in items]} | {done}/{total} | {el/done:.2f}s/frame | ETA {(total-done)*el/done/60:.1f} min")
log("DONE")
