"""Finale (memorial card) background, rays, particles, hero cut-out with shadow + rim."""
import json, numpy as np, cv2
from .common import ROOT

OUT = {"916": (1080, 1920), "169": (1920, 1080)}
PLATE_FULL = (2160, 3840)

def ease(p): p = min(max(p, 0.0), 1.0); return 1 - (1 - p) ** 2.2

def silver(img_bgr, cfg, target_mean=0.76):
    """high-key monochrome silver: percentile stretch + gamma solved to hit target mean luminance."""
    g = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    lo, hi = np.percentile(g, [1, 99.5]); g = np.clip((g - lo) / (hi - lo), 0, 1)
    lo_, hi_ = 0.0, 1.0
    for _ in range(25):
        gm = (lo_ + hi_) / 2
        y = 0.30 + 0.66 * g ** gm          # gamma <1 lifts shadows; floor 0.30 = no deep blacks
        # soft contrast
        y = y + 0.25 * (y * y * (3 - 2 * y) - y)
        if y.mean() > target_mean: lo_ = gm
        else: hi_ = gm
    t = np.array(cfg["finale"]["silver"]["tint"], np.float32)
    return np.clip(y[..., None] * t, 0, 1)

class Finale:
    def __init__(self, cfg, aspect, hero2x=False, card_mask=None):
        self.cfg, self.aspect = cfg, aspect
        self.W, self.H = OUT[aspect]; fc = cfg["finale"]; self.fc = fc
        plate = cv2.imread(f"{ROOT}/work/hero/plate_clean.png")
        tm = fc.get("target_mean", 0.76)
        hk = silver(plate, cfg, tm)                                    # high-key (inside card)
        dk = cv2.GaussianBlur(hk, (0, 0), 9)                           # outside the card: darker, softer
        dk = dk ** 1.6 * 0.55
        bz = fc["bg_zoom"][1]
        if aspect == "916": self.sb = self.W / 2160; self.C = (1080.0, 1920.0)
        else: self.sb = self.W / 2160; self.C = (1080.0, float(fc["169"]["plate_crop_cy_full"]))
        s0 = self.sb * bz
        sz = (int(round(2160 * s0)), int(round(3840 * s0)))
        self.s0 = sz[0] / 2160
        self.hk = cv2.resize(hk * 255, sz, interpolation=cv2.INTER_AREA).astype(np.float32)
        self.dk = cv2.resize(dk * 255, sz, interpolation=cv2.INTER_AREA).astype(np.float32)
        self.card_mask = card_mask
        self.span = float(cfg['silver_end_f'] - 450)
        self.hero_layer = HeroLayer(cfg, aspect, hero2x, fc[aspect], None, self.span)
        self._particles()
        self._rays_grid()

    # -------- background with parallax --------
    def bg(self, f):
        p = (f - 450) / self.span; z = 1 + (self.fc["bg_zoom"][1] - 1) * ease(p) * 1.0
        cx, cy = self.C[0] * self.s0, self.C[1] * self.s0
        r = z * self.sb / self.s0
        M = np.float32([[r, 0, self.W / 2 - cx * r], [0, r, self.H / 2 - cy * r]])
        hk = cv2.warpAffine(self.hk, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        if self.card_mask is None: return hk
        dk = cv2.warpAffine(self.dk, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        m = self.card_mask[..., None]
        return hk * m + dk * (1 - m)

    def bg_dark(self, f):
        p = (f - 450) / self.span; z = 1 + (self.fc['bg_zoom'][1] - 1) * ease(p)
        cx, cy = self.C[0] * self.s0, self.C[1] * self.s0; r = z * self.sb / self.s0
        M = np.float32([[r, 0, self.W / 2 - cx * r], [0, r, self.H / 2 - cy * r]])
        return cv2.warpAffine(self.dk, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

    def hero(self, img, f): return self.hero_layer.draw(img, f)

    # -------- rays --------
    def _rays_grid(self):
        w, h = self.W // 4, self.H // 4
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); self.rx, self.ry = xx * 4, yy * 4
        rng = np.random.default_rng(5)
        self.ray_th = [np.sort(rng.uniform(0.18, 1.35, 7)) for _ in range(2)]
        self.ray_w = [rng.uniform(0.035, 0.09, 7) for _ in range(2)]
        self.ray_ph = rng.uniform(0, 6.28, (2, 7))

    def rays(self, img, f):
        a = self.fc["rays"]
        if a <= 0: return img
        t = (f - 450) / 60.0; acc = np.zeros(self.rx.shape, np.float32)
        for side, x0, sg in ((0, 0.0, 1.0), (1, float(self.W), -1.0)):
            th = np.arctan2(self.ry + 1, (self.rx - x0) * sg + 1e-3)
            dist = np.hypot(self.rx - x0, self.ry) / (0.95 * self.H)
            fall = np.exp(-dist * 1.3)
            for k in range(7):
                c = self.ray_th[side][k] + 0.05 * np.sin(0.5 * t + self.ray_ph[side][k])
                acc += (0.6 + 0.4 * np.sin(0.8 * t + self.ray_ph[side][k] * 2)) * np.exp(-((th - c) / self.ray_w[side][k]) ** 2) * fall
        acc = cv2.GaussianBlur(acc, (0, 0), 2.0)
        acc = cv2.resize(acc, (self.W, self.H), interpolation=cv2.INTER_LINEAR)[..., None]
        k = np.array([0.90, 0.97, 1.0], np.float32)  # warm white (BGR)
        return 255 - (255 - np.clip(img, 0, 255)) * (1 - np.clip(a * acc, 0, 0.9) * k)

    # -------- particles --------
    def _particles(self):
        rng = np.random.default_rng(21); n = self.fc["particles"]
        self.px = rng.uniform(0, self.W, n); self.py = rng.uniform(0, self.H, n)
        self.pz = rng.uniform(0.25, 1.0, n); self.pph = rng.uniform(0, 6.28, n)
        self.pvx = rng.normal(0, 6, n); self.pn = n
        self.pbig = rng.random(n) < 0.18

    def particles(self, img, f, front=False):
        t = (f - 450) / 60.0; h, w = self.H // 2, self.W // 2
        L = np.zeros((h, w), np.float32); B = np.zeros((h, w), np.float32)
        sc = self.W / 1080 if self.aspect == "916" else self.W / 1920
        for i in range(self.pn):
            if (self.pz[i] > 0.7) != front: continue
            x = (self.px[i] + self.pvx[i] * t * self.pz[i]) % self.W
            y = (self.py[i] - (14 + 40 * self.pz[i]) * t * sc) % self.H
            tw = 0.5 + 0.5 * np.sin(t * (1.5 + 2 * self.pz[i]) + self.pph[i])
            if self.pbig[i]: cv2.circle(B, (int(x / 2), int(y / 2)), max(2, int(7 * self.pz[i] * sc)), 0.35 * tw, -1, cv2.LINE_AA)
            else: cv2.circle(L, (int(x / 2), int(y / 2)), max(1, int(1.6 * self.pz[i] * sc)), tw, -1, cv2.LINE_AA)
        L = cv2.GaussianBlur(L, (0, 0), 0.8) * 1.5 + cv2.GaussianBlur(L, (0, 0), 3.0) * 1.2
        B = cv2.GaussianBlur(B, (0, 0), 5 * sc)
        add = cv2.resize(L + B, (self.W, self.H), interpolation=cv2.INTER_LINEAR)[..., None] * 255 * (0.7 if not front else 0.5)
        return 255 - (255 - np.clip(img, 0, 255)) * (255 - np.clip(add, 0, 255)) / 255


class HeroLayer:
    def __init__(self, cfg, aspect, hero2x, fa, path2x=None, span=210.0, comic=False, zfun=None, zmax=None):
        self.W, self.H = OUT[aspect]; fc = cfg["finale"]; self.fc = fc; self.span = span; self.comic = comic
        bb = json.load(open(f"{ROOT}/work/hero/bbox.json"))
        x0, y0, x1, y1 = bb["bbox_xyxy"]
        if comic:
            im = cv2.imread(path2x, cv2.IMREAD_UNCHANGED)
            ns = cv2.imread(f"{ROOT}/work/comic/hero_comic_noshadow_rgba.png", cv2.IMREAD_UNCHANGED)
            ys, xs = np.nonzero(ns[..., 3] > 127)
            res = 1; pivot_src = ((xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2); height_src = float(ys.max() - ys.min())
        elif hero2x:
            im = cv2.imread(path2x or f"{ROOT}/work/upscale/hero_rgba_2x.png", cv2.IMREAD_UNCHANGED)
            meta = json.load(open(f"{ROOT}/work/upscale/hero_2x_meta.json")); ox, oy = meta["crop_origin"]; res = meta["scale"]
            pivot_src = (((x0 + x1) / 2 - ox) * res, ((y0 + y1) / 2 - oy) * res); height_src = (y1 - y0) * res
        else:
            full = cv2.imread(f"{ROOT}/work/hero/hero_rgba.png", cv2.IMREAD_UNCHANGED)
            ox, oy, res = 889, 1372, 1; im = full[oy:oy + 1076, ox:ox + 959]
            pivot_src = (((x0 + x1) / 2 - ox), ((y0 + y1) / 2 - oy)); height_src = (y1 - y0)
        self.zmax = zmax or fc["hero_zoom"][1]
        self.zfun = zfun or (lambda f: 1 + (fc["hero_zoom"][1] - 1) * ease((f - 450) / self.span if self.span else 1.0))
        imf = im.astype(np.float32); a = imf[..., 3:] / 255
        pm = np.concatenate([imf[..., :3] * a, a], 2)
        k = fa["hero_h_frac"] * self.H / height_src * self.zmax   # prebuilt scale vs source pixels
        pad = int(0.25 * max(im.shape[:2]) * k)
        w2, h2 = int(round(im.shape[1] * k)), int(round(im.shape[0] * k))
        hp = cv2.resize(pm, (w2, h2), interpolation=cv2.INTER_AREA)
        A = hp[..., 3]
        if comic: fc = dict(fc, rim=0.0, shadow=0.0)
        # tidy edge: slight alpha contrast, scale colour with it (kills halo)
        A2 = A if comic else np.clip((A - 0.10) / 0.80, 0, 1); A2 = A2 if comic else A2 * A2 * (3 - 2 * A2) * 0.3 + A2 * 0.7
        ratio = np.where(A > 1e-4, A2 / np.maximum(A, 1e-4), 0)[..., None]
        hp[..., :3] *= np.minimum(ratio, 1.0); hp[..., 3] = A2
        A = hp[..., 3]
        # rim light on the edge facing the light
        L = np.array(fc["light_dir"], np.float32); L /= np.linalg.norm(L)
        Ab = cv2.GaussianBlur(A, (0, 0), max(1.0, 2.0 * k / (0.5 if res == 1 else 1)))
        gx = cv2.Sobel(Ab, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(Ab, cv2.CV_32F, 0, 1, ksize=3)
        mag = np.hypot(gx, gy) + 1e-6
        facing = np.clip((-gx * L[0] - gy * L[1]) / mag, 0, 1) ** 1.5
        rim = np.clip(mag * 4.0, 0, 1) * facing * A
        rim = cv2.GaussianBlur(rim, (0, 0), 0.8)
        lum = (0.2 * hp[..., 0] + 0.6 * hp[..., 1] + 0.2 * hp[..., 2])[..., None]
        rimc = np.array([225, 240, 255], np.float32)        # warm white, BGR
        hp[..., :3] = hp[..., :3] * (1 + 0.35 * fc["rim"] * rim[..., None]) + rimc * fc["rim"] * 0.55 * rim[..., None] * A[..., None]
        hp[..., :3] = np.minimum(hp[..., :3], 255 * A[..., None] + 1e-3)
        # canvas with padding, shadow
        Hc, Wc = h2 + 2 * pad, w2 + 2 * pad
        can = np.zeros((Hc, Wc, 4), np.float32); can[pad:pad + h2, pad:pad + w2] = hp
        Ac = can[..., 3]
        rows = np.nonzero(Ac.max(1) > 0.5)[0]; ybot = int(rows.max())
        band = Ac[max(0, ybot - int(0.06 * h2)):ybot + 1]
        xs = np.nonzero(band.max(0) > 0.5)[0]; xc = float(xs.mean()) if len(xs) else Wc / 2
        # cast shadow: flatten + shear away from light
        sx = -L[0] / max(abs(L[1]), 0.2) * 0.9; sy = 0.16
        Ms = np.float32([[1, sx * 1.0, -sx * ybot], [0, -sy, ybot + sy * ybot]])   # y' = ybot - sy*(y - ybot)... flattened below feet line
        Ms = np.float32([[1, sx, -sx * ybot], [0, sy, ybot * (1 - sy)]])
        cast = cv2.warpAffine(Ac, Ms, (Wc, Hc), flags=cv2.INTER_LINEAR)
        cast = cv2.GaussianBlur(cast, (0, 0), 0.008 * Hc) * 0.5
        con = np.zeros((Hc, Wc), np.float32)
        cv2.ellipse(con, (int(xc), ybot), (int(0.20 * w2), int(0.028 * h2)), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        con = cv2.GaussianBlur(con, (0, 0), 0.012 * Hc)
        sh_ = np.clip(np.maximum(cast, con * 0.9) * fc["shadow"] * 1.6, 0, 0.75)
        sh_ = sh_ * (1 - np.clip(Ac * 1.0, 0, 1))                  # only outside the body (body occludes)
        self.can, self.shadow = can, sh_
        # pivot in canvas px
        self.pivot_c = (pivot_src[0] * k + pad, pivot_src[1] * k + pad)
        self.hero_A = (fa["pivot"][0] * self.W, fa["pivot"][1] * self.H)

    def layer(self, f):
        r = self.zfun(f) / self.zmax
        qx, qy = self.pivot_c; ax, ay = self.hero_A
        M = np.float32([[r, 0, ax - qx * r], [0, r, ay - qy * r]])
        h4 = cv2.warpAffine(self.can, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderValue=0)
        sh = cv2.warpAffine(self.shadow, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderValue=0)
        return h4, sh

    def draw(self, img, f):
        h4, sh = self.layer(f)
        img = img * (1 - sh[..., None] * np.array([1.0, 1.0, 0.97], np.float32))
        return h4[..., :3] + img * (1 - h4[..., 3:])
