"""Card flip (silver face -> BOOM face), BOOM face construction (with placeholders), hit FX."""
import os, json, numpy as np, cv2
from .common import ROOT
from .overlays import Seq
from .finale import HeroLayer, OUT

def card_rect(aspect):
    """Card rectangle in output px. Prefers the graphics agent's JSON, else the geometry.ts formula."""
    for p in (f"{ROOT}/motion/out/card_rect.json", f"{ROOT}/work/comp/card_rect.json"):
        if os.path.exists(p):
            j = json.load(open(p)); j = j.get(aspect, j.get({"916": "portrait", "169": "landscape"}[aspect], None)) or j
            if all(k in j for k in "xywh") or all(k in j for k in ("x", "y", "w", "h")):
                return [int(round(j[k])) for k in ("x", "y", "w", "h")]
    W, H = OUT[aspect]
    if H > W: w = W * 0.9; return [int(round(W * 0.05)), int(round(H * 0.075)), int(round(w)), int(round(w * 1.4))]
    w = H * 0.9 / 1.4; return [int(round((W - w) / 2)), int(round(H * 0.05)), int(round(w)), int(round(w * 1.4))]

def rounded_mask(w, h, r):
    m = np.zeros((h * 2, w * 2), np.uint8)
    cv2.rectangle(m, (r * 2, 0), (w * 2 - r * 2, h * 2), 255, -1); cv2.rectangle(m, (0, r * 2), (w * 2, h * 2 - r * 2), 255, -1)
    for cx, cy in ((r, r), (w - r, r), (r, h - r), (w - r, h - r)): cv2.circle(m, (cx * 2, cy * 2), r * 2, 255, -1, cv2.LINE_AA)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

def ease_io(x): x = min(max(x, 0.0), 1.0); return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2

class Flip:
    def __init__(self, cfg, aspect, fin, hero2x):
        self.cfg, self.aspect, self.fin = cfg, aspect, fin
        self.W, self.H = OUT[aspect]
        self.rect = card_rect(aspect); x, y, w, h = self.rect
        self.bc = cfg["boom"]
        self.back, self.front = Seq("BoomBack" + aspect), Seq("BoomFront" + aspect)
        comic = f"{ROOT}/work/comic/hero_comic_rgba.png"
        self.comic = os.path.exists(comic)
        hit, end = cfg["boom_hit_f"], cfg["frames"] - 1
        sm = lambda t: (lambda t: t * t * (3 - 2 * t))(min(max(t, 0.0), 1.0))
        hp = self.bc["hero_pop"]
        def zfun(f):
            if f < hit: return hp[0]
            k = f - hit
            z = hp[0] + (hp[1] - hp[0]) * sm(k / 6) if k < 6 else hp[1] + (1.0 - hp[1]) * sm((k - 6) / 9) if k < 15 else 1.0
            return z * (1 + (self.bc["hero_push"] - 1) * sm((f - hit) / max(1, end - hit)))
        fa = {"hero_h_frac": self.bc["hero_h_card"] * h / self.H, "pivot": [(x + self.bc["pivot_card"][0] * w) / self.W, (y + self.bc["pivot_card"][1] * h) / self.H]}
        self.hero = HeroLayer(cfg, aspect, True, fa, comic, 0, True, zfun, hp[1] * self.bc["hero_push"]) if self.comic else (HeroLayer(cfg, aspect, True, fa, None, 0, False, zfun, hp[1] * self.bc["hero_push"]) if hero2x else None)
        self.have_boom = bool(self.back and self.front)
        self.placeholder = None
        self.rng = np.random.default_rng(3)

    # ---- faces (premultiplied BGRA float32, card-rect sized) ----
    def silver_face(self, frame_bgr, mask):
        x, y, w, h = self.rect
        a = mask[y:y + h, x:x + w, None] if mask is not None else rounded_mask(w, h, int(0.045 * w))[..., None]
        return np.concatenate([frame_bgr[y:y + h, x:x + w] * a, a], 2)

    def _placeholder(self):
        if self.placeholder is None:
            x, y, w, h = self.rect
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); ang = np.arctan2(yy - h / 2, xx - w / 2)
            rays = 0.5 + 0.5 * np.sign(np.sin(ang * 12))
            r = np.hypot(xx - w / 2, yy - h / 2) / h
            img = np.zeros((h, w, 3), np.float32)
            img[..., 0] = 40 + 30 * rays; img[..., 1] = 190 + 40 * rays - 120 * r; img[..., 2] = 255
            img = np.clip(img, 0, 255).astype(np.uint8)
            cv2.putText(img, "BOOM!", (int(w * 0.08), int(h * 0.55)), cv2.FONT_HERSHEY_DUPLEX, w / 130, (20, 20, 20), int(w / 40) + 3, cv2.LINE_AA)
            cv2.putText(img, "(placeholder)", (int(w * 0.3), int(h * 0.9)), cv2.FONT_HERSHEY_SIMPLEX, w / 500, (20, 20, 20), 2, cv2.LINE_AA)
            self.placeholder = img.astype(np.float32)
        return self.placeholder

    def boom_face(self, f, mask):
        x, y, w, h = self.rect
        m = mask[y:y + h, x:x + w] if mask is not None else rounded_mask(w, h, int(0.045 * w))
        if not self.have_boom:
            rgb = self._placeholder().copy()
            if self.hero is not None:
                hl, sh = self.hero.layer(f)
                full = np.zeros((self.H, self.W, 3), np.float32); full[y:y + h, x:x + w] = rgb
                full = self.hero.draw(full, f); rgb = full[y:y + h, x:x + w]
            return np.concatenate([rgb * m[..., None], m[..., None]], 2)
        full = np.zeros((self.H, self.W, 4), np.float32)
        def ov(dst, pm):
            if pm is None: return dst
            return np.concatenate([pm[..., :3] + dst[..., :3] * (1 - pm[..., 3:]), pm[..., 3:] + dst[..., 3:] * (1 - pm[..., 3:])], 2)
        full = ov(full, self.back.get(f))
        if self.hero is not None:
            h4, sh = self.hero.layer(f)
            full[..., :3] *= (1 - sh[..., None] * 0.9) if False else 1
            full = ov(full, h4)
        full = ov(full, self.front.get(f))
        face = full[y:y + h, x:x + w] * m[..., None]
        return face

    # ---- flip geometry ----
    def theta(self, f):
        c = self.cfg; u = (f - c["flip_start_f"]) / max(1, c["flip_end_f"] - c["flip_start_f"])
        if u <= 0: return 0.0
        if u >= 1: return 180.0
        k = 0.85
        if u < k: return 180.0 * ease_io(u / k)
        return 180.0 + self.bc["flip"]["overshoot_deg"] * np.sin(np.pi * (u - k) / (1 - k))

    def place(self, bg, face_pm, theta, scale, silver):
        x, y, w, h = self.rect; fl = self.bc["flip"]
        th = np.deg2rad(theta); c, s = np.cos(th), np.sin(th); D = fl["distance"] * h
        sg = 1.0 if silver else -1.0
        # (u,v) texture corners TL, TR, BR, BL -> screen
        def proj(xx, zz, yy):
            k = D / (D + zz); return (self.W / 2 + (x + w / 2 - self.W / 2) * 0 + 0, 0), k
        cx, cy = x + w / 2, y + h / 2
        corners = []
        for (u, v) in ((0, 0), (1, 0), (1, 1), (0, 1)):
            ex = (-1 if u == 0 else 1)
            xx = sg * ex * (w / 2) * c; zz = sg * ex * (w / 2) * s
            k = D / (D + zz)
            corners.append((cx + xx * k * scale, cy + (v - 0.5) * h * k * scale))
        src = np.float32([[0, 0], [w, 0], [w, h], [0, h]]); dst = np.float32(corners)
        Mx = cv2.getPerspectiveTransform(src, dst)
        pm = cv2.warpPerspective(face_pm, Mx, (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        dark = 1 - fl["darken"] * abs(np.sin(th)) ** 1.3
        a = pm[..., 3:]
        sh = cv2.GaussianBlur(a, (0, 0), 0.014 * self.H); sh = np.roll(sh, int(0.02 * self.H), axis=0)[..., None] if sh.ndim == 2 else np.roll(sh, int(0.02 * self.H), axis=0)
        shade = 0.40 * abs(np.sin(th)) ** 0.6 + 0.18
        out = bg * (1 - shade * np.reshape(sh, (self.H, self.W, 1)))
        return pm[..., :3] * dark + out * (1 - a)

    # ---- hit FX ----
    def hit(self, img, f, light=0.0):
        c = self.cfg; k = f - c["boom_hit_f"]; hc = self.bc["hit"]
        if k < 0 or k > 28: return img
        cx, cy = self.rect[0] + self.rect[2] / 2, self.rect[1] + self.rect[3] / 2
        H, W = img.shape[:2]; add = np.zeros((H // 2, W // 2, 3), np.float32)
        r = (0.06 + 0.055 * k) * max(W, H)
        wd = max(1, int(26 * (1 - k / 28) * W / 1080 if H > W else 26 * (1 - k / 28) * W / 1920))
        al = (1 - k / 28) ** 1.5
        cv2.circle(add, (int(cx / 2), int(cy / 2)), int(r / 2), (al, al, al), wd, cv2.LINE_AA)
        cv2.circle(add, (int(cx / 2), int(cy / 2)), int(r * 0.62 / 2), (0.3 * al, 0.9 * al, 1.0 * al), max(1, wd // 2), cv2.LINE_AA)
        rg = np.random.default_rng(9)
        for i in range(28):
            a = rg.uniform(0, 6.283); r0 = r * rg.uniform(0.35, 0.8); r1 = r0 + r * rg.uniform(0.15, 0.4) * (1 - k / 28)
            cv2.line(add, (int((cx + np.cos(a) * r0) / 2), int((cy + np.sin(a) * r0) / 2)), (int((cx + np.cos(a) * r1) / 2), int((cy + np.sin(a) * r1) / 2)), (0.5 * al, 0.9 * al, 1.0 * al), 2, cv2.LINE_AA)
        add = cv2.GaussianBlur(add, (0, 0), 1.5) * 255 * hc["burst"]
        add = cv2.resize(add, (W, H), interpolation=cv2.INTER_LINEAR)
        scr = 255 - (255 - np.clip(img, 0, 255)) * (255 - np.clip(add, 0, 255)) / 255
        if light > 0:   # screen-blended white vanishes on the light stage: normal-over a deeper neon tint instead
            m = np.clip(add.max(-1, keepdims=True) / 255 * 1.1, 0, 1) * 0.55
            lit = img * (1 - m) + np.array([40, 205, 120], np.float32) * m
            img = scr * (1 - light) + lit * light
        else: img = scr
        if k < hc["flash_frames"]:
            fa = hc["flash"] * (1 - k / hc["flash_frames"]) ** 2
            img = img * (1 - fa) + 255 * fa
        return img

    def shake(self, img, f):
        k = f - self.cfg["boom_hit_f"]; hc = self.bc["hit"]
        if k < 0 or k >= 6: return img
        rg = np.random.default_rng(100 + k); amp = hc["shake_px"] * (1 - k / 6) * (self.W / 1080 if self.H > self.W else self.W / 1920)
        d = rg.uniform(-1, 1, 2) * amp
        return cv2.warpAffine(img, np.float32([[1, 0, d[0]], [0, 1, d[1]]]), (self.W, self.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
