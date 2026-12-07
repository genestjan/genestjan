"""Posters: output/SKY_poster.png (silver, PosterCard + plate + 2x hero) and output/SKY_poster_boom.png (BOOM card, comic hero).
Silver: Remotion PosterCard --scale=2 with card.posterBackground / card.playerImage (files copied into motion/public/).
BOOM: BoomBack916/BoomFront916 stills at scale 2.1152 (card rect -> 2056x2878), comic hero in between, composited here."""
import os, sys, json, subprocess, shutil
import numpy as np, cv2
from .common import ROOT
from .config import load
from . import finale as F
from .cardflip import rounded_mask

PUB = f"{ROOT}/motion/public"; TMP = f"{ROOT}/work/comp/poster"

def over_pm(dst, pm):
    return np.concatenate([pm[..., :3] + dst[..., :3] * (1 - pm[..., 3:]), pm[..., 3:] + dst[..., 3:] * (1 - pm[..., 3:])], 2)

def hero_canvas(cfg, size, pivot_frac, h_frac, comic=False):
    F.OUT["_p"] = size
    fa = {"hero_h_frac": h_frac, "pivot": pivot_frac}
    path = f"{ROOT}/work/comic/hero_comic_rgba.png" if comic else None
    hl = F.HeroLayer(cfg, "_p", True, fa, path, 0, comic, lambda f: 1.0, 1.0)
    h4, sh = hl.layer(0)
    return h4, sh

def silver(cfg):
    os.makedirs(TMP, exist_ok=True)
    # --- background plate 2160x3024: high-key inside card, dark/blurred outside ---
    plate = cv2.imread(f"{ROOT}/work/hero/plate_clean.png")
    hk = F.silver(plate, cfg, 0.76); dk = cv2.GaussianBlur(hk, (0, 0), 9) ** 1.6 * 0.55
    y0 = 500
    hk = hk[y0:y0 + 3024]; dk = dk[y0:y0 + 3024]
    x, y, w, h = 52, 72.8, 2056, 2878.4
    m = np.zeros((3024, 2160), np.float32); xi, yi, wi, hi_ = int(x), int(round(y)), int(w), int(round(h))
    m[yi:yi + hi_, xi:xi + wi] = rounded_mask(wi, hi_, 94)
    m = cv2.GaussianBlur(m, (0, 0), 2)[..., None]
    bg = (hk * m + dk * (1 - m)) * 255
    cv2.imwrite(f"{PUB}/sky_poster_bg.png", np.clip(bg, 0, 255).astype(np.uint8))
    # --- hero into the playerImage box (0.78w x 0.86h of the poster card, anchored bottom) ---
    bw, bh = 1604, 2475
    fa = cfg["finale"]["916"]
    u, v = fa["pivot"][0] * 1080 - 54, fa["pivot"][1] * 1920 - 144          # pivot inside video card rect
    cu, cv_ = u / 972, v / 1360.8; ch = fa["hero_h_frac"] * 1920 / 1360.8     # as fractions of card
    px = 26 + cu * 1028 - (26 + 0.11 * 1028); py = 36.4 + cv_ * 1439.2 - (36.4 + 0.12 * 1439.2)
    h4, sh = hero_canvas(cfg, (bw, bh), [px * 2 / bw, py * 2 / bh], ch * 1439.2 * 2 / bh)
    alpha_sh = np.clip(sh * 1.0, 0, 0.8)
    out = np.zeros((bh, bw, 4), np.float32)
    out[..., 3] = alpha_sh                                                  # black shadow
    out = over_pm(out, h4)
    a = out[..., 3:]; rgb = np.where(a > 1e-4, out[..., :3] / np.maximum(a, 1e-4), 0)
    cv2.imwrite(f"{PUB}/sky_poster_hero.png", np.clip(np.concatenate([rgb, a * 255], 2), 0, 255).astype(np.uint8))
    # --- props: live config + our two files ---
    live = json.load(open(f"{ROOT}/work/comp/config_live.json"))
    live["card"]["posterBackground"] = "sky_poster_bg.png"; live["card"]["playerImage"] = "sky_poster_hero.png"
    json.dump({"config": live}, open(f"{TMP}/props_silver.json", "w"))
    out_png = f"{ROOT}/output/SKY_poster.png"
    subprocess.call(["pkill", "-f", "chromium"])
    subprocess.check_call(["npx", "remotion", "still", "src/index.ts", "PosterCard", out_png, "--scale=2", f"--props={TMP}/props_silver.json",
                           "--browser-executable=/opt/pw-browsers/chromium", "--log=error"], cwd=f"{ROOT}/motion")
    return out_png

def boom(cfg):
    os.makedirs(TMP, exist_ok=True); sc = 2056 / 972
    live = json.load(open(f"{ROOT}/work/comp/config_live.json")); json.dump({"config": live}, open(f"{TMP}/props_live.json", "w"))
    faces = {}
    for nm in ("BoomBack916", "BoomFront916"):
        subprocess.call(["pkill", "-f", "chromium"])
        p = f"{TMP}/{nm}.png"
        subprocess.check_call(["npx", "remotion", "still", "src/index.ts", nm, p, f"--scale={sc}", "--frame=816", f"--props={TMP}/props_live.json",
                               "--browser-executable=/opt/pw-browsers/chromium", "--log=error"], cwd=f"{ROOT}/motion")
        im = cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32); a = im[..., 3:] / 255
        faces[nm] = np.concatenate([im[..., :3] * a, a], 2)
    x0, y0 = int(round(54 * sc)), int(round(144 * sc)); cw, chh = 2056, 2878
    back = faces["BoomBack916"][y0:y0 + chh, x0:x0 + cw]; front = faces["BoomFront916"][y0:y0 + chh, x0:x0 + cw]
    bc = cfg["boom"]
    h4, sh = hero_canvas(cfg, (cw, chh), bc["pivot_card"], bc["hero_h_card"], comic=True)
    face = over_pm(back, h4); face = over_pm(face, front)
    m = rounded_mask(cw, chh, 94)[..., None]
    # poster canvas: gradient bg + soft shadow + card
    H, W = 3024, 2160
    yy = np.linspace(0, 1, H)[:, None, None]; xx = np.linspace(0, 1, W)[None, :, None]
    t = np.clip(0.5 * (yy + xx), 0, 1)
    canvas = (np.array([0xf0, 0xec, 0xe9], np.float32) * (1 - t) + np.array([0xd4, 0xcd, 0xc9], np.float32) * t)
    cx, cy = 52, 73
    shadow = np.zeros((H, W), np.float32); shadow[cy + 30:cy + 30 + chh, cx:cx + cw] = m[..., 0]
    canvas = canvas * (1 - 0.35 * cv2.GaussianBlur(shadow, (0, 0), 28)[..., None])
    reg = canvas[cy:cy + chh, cx:cx + cw]
    a = face[..., 3:] * m
    canvas[cy:cy + chh, cx:cx + cw] = face[..., :3] * m + reg * (1 - a)
    out = f"{ROOT}/output/SKY_poster_boom.png"
    cv2.imwrite(out, np.clip(canvas, 0, 255).astype(np.uint8))
    return out

def main(argv):
    cfg = load()
    which = argv[0] if argv else "both"
    if which in ("both", "silver"): print(silver(cfg))
    if which in ("both", "boom"): print(boom(cfg))
