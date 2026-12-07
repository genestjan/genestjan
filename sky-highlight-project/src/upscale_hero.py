"""Upscale the hero cutout 2x for print. RGB via Real-ESRGAN (spandrel), alpha via Lanczos.
Usage: OMP_NUM_THREADS=2 python src/upscale_hero.py [--model baseline|x2plus|general|all] [--best NAME]
Writes variants to work/upscale/_v_<name>.png and the chosen one to hero_rgba_2x.png (+meta json)."""
import os, sys, json, time, argparse
os.environ.setdefault("OMP_NUM_THREADS", "2")
import numpy as np, cv2, torch
from PIL import Image
torch.set_num_threads(2)
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = f"{R}/work/hero/hero_rgba.png"; OUT = f"{R}/work/upscale"; MD = f"{R}/models/upscale"
BBOX = (969, 1452, 1768, 2368); PAD = 80

def crop():
    im = Image.open(SRC).convert("RGBA"); W, H = im.size
    x0, y0 = max(0, BBOX[0]-PAD), max(0, BBOX[1]-PAD)
    x1, y1 = min(W, BBOX[2]+PAD), min(H, BBOX[3]+PAD)
    return np.array(im.crop((x0, y0, x1, y1))), (x0, y0, x1, y1)

def sr(rgb, weights, tile=256, ov=16):
    from spandrel import ModelLoader
    m = ModelLoader().load_from_file(f"{MD}/{weights}").eval()
    t = torch.from_numpy(rgb).permute(2, 0, 1)[None].float() / 255
    s = m.scale; _, _, H, W = t.shape
    out = torch.zeros(1, 3, H*s, W*s); wt = torch.zeros(1, 1, H*s, W*s)
    step = tile - 2*ov
    with torch.inference_mode():
        for y in range(0, H, step):
            for x in range(0, W, step):
                ya, xa = max(0, y-ov), max(0, x-ov)
                yb, xb = min(H, y+step+ov), min(W, x+step+ov)
                o = m(t[:, :, ya:yb, xa:xb]).clamp(0, 1)
                # feathered blend weights
                h, w = o.shape[2:]
                wy = torch.ones(h); wx = torch.ones(w); r = ov*s
                if ya > 0: wy[:r] = torch.linspace(0.01, 1, r)
                if yb < H: wy[-r:] = torch.linspace(1, 0.01, r)
                if xa > 0: wx[:r] = torch.linspace(0.01, 1, r)
                if xb < W: wx[-r:] = torch.linspace(1, 0.01, r)
                ww = (wy[:, None]*wx[None, :])[None, None]
                out[:, :, ya*s:yb*s, xa*s:xb*s] += o*ww; wt[:, :, ya*s:yb*s, xa*s:xb*s] += ww
    out = (out/wt)[0].permute(1, 2, 0).numpy()
    return (out*255).round().astype(np.uint8)

def to2x(img, size):  # size=(w,h)
    return cv2.resize(img, size, interpolation=cv2.INTER_AREA if img.shape[1] > size[0] else cv2.INTER_LANCZOS4)

def alpha2x(a, size):
    up = cv2.resize(a, size, interpolation=cv2.INTER_LANCZOS4).astype(np.float32)/255
    up = np.clip(up, 0, 1)
    s = up*up*(3-2*up)                       # smoothstep
    return (np.clip(up*0.5 + s*0.5, 0, 1)*255).round().astype(np.uint8)  # slight sharpen

def baseline(rgb, size):
    up = cv2.resize(rgb, size, interpolation=cv2.INTER_LANCZOS4)
    bl = cv2.GaussianBlur(up, (0, 0), 1.2)
    return cv2.addWeighted(up, 1.5, bl, -0.5, 0)  # unsharp amount 0.5

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--best", default=None); a = ap.parse_args()
    c, box = crop(); h, w = c.shape[:2]; size = (w*2, h*2)
    rgb, al = c[..., :3], c[..., 3]
    A = alpha2x(al, size); T = {}
    runs = {"baseline": lambda: baseline(rgb, size),
            "x2plus": lambda: to2x(sr(rgb, "RealESRGAN_x2plus.pth"), size),
            "general_x4v3": lambda: to2x(sr(rgb, "realesr-general-x4v3.pth"), size)}
    for k, f in runs.items():
        t0 = time.time(); r = f(); T[k] = round(time.time()-t0, 1)
        Image.fromarray(np.dstack([r, A]), "RGBA").save(f"{OUT}/_v_{k}.png"); print(k, T[k], "s", flush=True)
    json.dump(T, open(f"{OUT}/_timings.json", "w"))
    best = a.best or "baseline"
    Image.open(f"{OUT}/_v_{best}.png").save(f"{OUT}/hero_rgba_2x.png")
    json.dump({"source": "work/hero/hero_rgba.png", "source_size": [2160, 3840], "crop_xyxy": list(box),
               "crop_origin": [box[0], box[1]], "crop_size": [w, h], "scale": 2, "out_size": [w*2, h*2],
               "method": best, "alpha": "lanczos2x+smoothstep"}, open(f"{OUT}/hero_2x_meta.json", "w"), indent=1)
