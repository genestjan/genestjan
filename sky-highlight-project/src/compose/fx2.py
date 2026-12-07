"""Extra polish FX: impact speed lines + neon colour flash, BOOM acrylic slab / light stage / holographic shine."""
import numpy as np, cv2

NEON = np.array([60, 240, 166], np.float32)   # BGR of the kit green (#A6F03C)

def screen(img, add):
    return 255 - (255 - np.clip(img, 0, 255)) * (255 - np.clip(add, 0, 255)) / 255

# ------------------------------------------------------------------ impact
def impact_fx(img, f, cfg, ip, subj_box):
    """f in [impact_f, impact_f+len): radial speed lines (kept off the subject) + brief neon flash. ip = impact point px, subj_box = (x0,y0,x1,y1)."""
    c = cfg["impact_fx"]; k = f - cfg["impact_f"]
    if k < 0 or k >= c["len"]: return img
    H, W = img.shape[:2]; sc = W / 1080 if H > W else W / 1920
    env = float(np.clip(1 - k / c["len"], 0, 1)) ** c["line_decay"]
    out = img
    if c["lines"] > 0:
        rg = np.random.default_rng(40 + k)                      # fresh pattern each frame = flicker
        n = c["n_lines"]; ang = np.sort(rg.uniform(0, 2 * np.pi, n)); half = rg.uniform(0.004, 0.016, n)
        R = np.hypot(W, H) * 1.1; r_in = c["r_in"] * max(W, H) * (1 + 0.04 * k)
        m = np.zeros((H // 2, W // 2), np.float32); cx, cy = ip
        for a, hw in zip(ang, half):
            rr = r_in * rg.uniform(1.0, 1.5)
            p0 = (cx + np.cos(a) * rr, cy + np.sin(a) * rr); pa = (cx + np.cos(a - hw) * R, cy + np.sin(a - hw) * R); pb = (cx + np.cos(a + hw) * R, cy + np.sin(a + hw) * R)
            cv2.fillConvexPoly(m, (np.float32([p0, pa, pb]) / 2 * 16).astype(np.int32), float(rg.uniform(0.55, 1.0)), cv2.LINE_AA, 4)
        m = cv2.resize(cv2.GaussianBlur(m, (0, 0), 0.7), (W, H), interpolation=cv2.INTER_LINEAR)
        x0, y0, x1, y1 = subj_box; pad = 0.07 * H
        keep = np.zeros((H // 4, W // 4), np.float32)
        cv2.ellipse(keep, (int((x0 + x1) / 8), int((y0 + y1) / 8)), (int((x1 - x0 + 2 * pad) / 8), int((y1 - y0 + 2 * pad) / 8)), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        keep = cv2.resize(cv2.GaussianBlur(keep, (0, 0), 14), (W, H), interpolation=cv2.INTER_LINEAR)
        a = (m * (1 - keep) * c["lines"] * env)[..., None]
        col = np.array([1.0, 1.0, 0.92], np.float32) * 255 * 0.5 + NEON * 0.5       # near-white with a green bias
        out = out * (1 - a) + col * a
    fl = c["flash"] * float(np.clip(1 - k / c["flash_len"], 0, 1)) ** 1.6
    if fl > 0.004: out = screen(out, NEON * fl * 1.6)
    return out


# ------------------------------------------------------------------ BOOM stage (light background, acrylic slab, holographic shine)
def smooth(x): x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)

def _rr(w, h, r, pad_to=None):
    """anti-aliased rounded-rect mask (float32 0..1) of size (h, w)."""
    m = np.zeros((h * 4, w * 4), np.uint8); r4 = int(r * 4)
    cv2.rectangle(m, (r4, 0), (w * 4 - 1 - r4, h * 4 - 1), 255, -1); cv2.rectangle(m, (0, r4), (w * 4 - 1, h * 4 - 1 - r4), 255, -1)
    for cx, cy in ((r4, r4), (w * 4 - 1 - r4, r4), (r4, h * 4 - 1 - r4), (w * 4 - 1 - r4, h * 4 - 1 - r4)): cv2.circle(m, (cx, cy), r4, 255, -1, cv2.LINE_AA)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

class BoomStage:
    def __init__(self, cfg, aspect, rect, W, H):
        self.cfg, self.c = cfg, cfg["boom_fx"]; self.W, self.H, self.rect = W, H, rect
        x, y, w, h = rect; self.cx, self.cy = x + w / 2, y + h / 2
        c = self.c; sc = W / 1080 if H > W else W / 1920
        pad = int(round(c["slab_pad"] * w)); self.pad = pad
        rc = int(0.045 * w)
        sx0, sy0 = x - pad, y - pad; sw, sh = w + 2 * pad, h + 2 * pad; self.slab_box = (sx0, sy0, sw, sh)
        self.bottom = sy0 + sh
        self.light = self._light_bg()
        full = np.zeros((H, W), np.float32)
        slab = _rr(sw, sh, rc + pad); card = _rr(w, h, rc)
        def put(a, m, x0, y0):
            ys0, xs0 = max(0, y0), max(0, x0); ys1, xs1 = min(H, y0 + m.shape[0]), min(W, x0 + m.shape[1])
            a[ys0:ys1, xs0:xs1] = m[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]; return a
        self.slab = put(full.copy(), slab, sx0, sy0); self.cardm = put(full.copy(), card, x, y)
        ring = np.clip(self.slab - self.cardm, 0, 1)                       # the glass border around the card
        # --- back layer (drawn under the card): soft contact shadow + glass body
        shd = cv2.GaussianBlur(np.roll(self.slab, int(0.016 * H), 0), (0, 0), 0.020 * H) * c["shadow"]
        shd2 = cv2.GaussianBlur(self.slab, (0, 0), 0.004 * H) * 0.5 * c["shadow"]
        a_sh = np.clip(shd + shd2, 0, 0.8) * (1 - self.slab)
        body = np.empty((H, W, 4), np.float32); body[..., :3] = np.array([92, 82, 74], np.float32)   # cool-neutral shadow colour (BGR)
        body[..., 3] = a_sh
        gl = ring * c["glass"]                                             # glass tint ring
        gcol = np.array([226, 220, 214], np.float32)
        back = body.copy(); back[..., :3] = body[..., :3] * body[..., 3:] ; back[..., 3] = a_sh
        back[..., :3] = back[..., :3] * (1 - gl[..., None]) + gcol * gl[..., None]; back[..., 3] = a_sh * (1 - gl) + gl
        self.back = back
        # --- front layer (over the card): edge highlights, inner bevel, diagonal gloss. premultiplied BGRA
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        u = np.clip((xx - sx0) / sw, 0, 1); v = np.clip((yy - sy0) / sh, 0, 1)
        edge_out = np.clip(self.slab - cv2.erode(self.slab, np.ones((3, 3), np.uint8), iterations=max(1, int(round(2.0 * sc)))), 0, 1)
        edge_in = np.clip(cv2.dilate(self.cardm, np.ones((3, 3), np.uint8), iterations=max(1, int(round(1.5 * sc)))) - self.cardm, 0, 1) * ring
        light_side = np.clip(1.0 - 0.9 * (u * 0.55 + v * 0.45) * 1.6 + 0.15, 0.12, 1.0)      # bright upper-left, dim lower-right
        dark_side = np.clip((u * 0.55 + v * 0.45) * 1.5 - 0.35, 0, 1)
        white = np.ones(3, np.float32) * 255
        f_rgb = np.zeros((H, W, 3), np.float32); f_a = np.zeros((H, W), np.float32)
        def add(m, rgb, al):                                              # normal-over onto the front layer (premultiplied)
            nonlocal f_rgb, f_a
            a = np.clip(m * al, 0, 1); f_rgb = f_rgb * (1 - a[..., None]) + np.asarray(rgb, np.float32) * a[..., None]; f_a = f_a * (1 - a) + a
        add(cv2.GaussianBlur(edge_out, (0, 0), 1.2 * sc), (120, 112, 104), 0.28)                  # faint dark rim so the glass reads on white
        add(edge_out, white, 0.95 * light_side + 0.25)                                       # bright outer edge
        add(cv2.GaussianBlur(edge_out, (0, 0), 6 * sc), white, 0.35 * light_side)                # soft edge glow
        add(edge_in, white, 0.55 * light_side + 0.15); add(edge_in * dark_side, (140, 130, 120), 0.20)    # inner bevel
        # glass gloss: two soft diagonal bands across the slab ring + card (very faint), top-left specular blob
        d = (xx - self.cx) * 0.62 + (yy - self.cy) * 0.78
        g1 = np.exp(-((d + 0.22 * h) / (0.10 * h)) ** 2); g2 = np.exp(-((d - 0.05 * h) / (0.03 * h)) ** 2) * 0.6
        add(self.slab, white, c["gloss"] * (g1 + g2))
        spec = np.exp(-(((xx - (sx0 + 0.16 * sw)) / (0.18 * sw)) ** 2 + ((yy - (sy0 + 0.10 * sh)) / (0.07 * sh)) ** 2))
        add(self.slab, white, 0.10 * spec)
        self.front = np.concatenate([f_rgb * f_a[..., None] * 0 + f_rgb * f_a[..., None], f_a[..., None]], 2) if False else np.concatenate([f_rgb * f_a[..., None], f_a[..., None]], 2)
        # reflection space below the slab
        self.refl_h = int(min(0.16 * H, H - self.bottom - 10)); self.refl_h = self.refl_h if self.refl_h > 40 else 0

    def _light_bg(self):
        W, H = self.W, self.H; cx, cy = self.cx, self.cy
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.hypot((xx - cx) / (0.75 * W), (yy - cy) / (0.62 * H))
        t = np.clip(r, 0, 1.4) ** 1.6
        centre = np.array([252, 252, 252], np.float32); edge = np.array([219, 221, 224], np.float32)   # BGR: soft white -> very light cool grey
        bg = centre + (edge - centre) * np.clip(t, 0, 1)[..., None]
        glow = np.exp(-((xx - cx) / (0.50 * W)) ** 2 - ((yy - cy) / (0.46 * H)) ** 2)[..., None]
        bg = bg + glow * np.array([4, 3, 3], np.float32)
        bg = bg + np.random.default_rng(1).uniform(-1.2, 1.2, (H, W, 1)).astype(np.float32)             # break banding
        return np.clip(bg, 0, 255)

    def L(self, f):
        c = self.cfg; return smooth((f - c["flip_end_f"]) / max(1, c["boom_hit_f"] + c["boom_fx"]["fade_extra"] - c["flip_end_f"]))

    def _warp(self, im, z):
        if abs(z - 1) < 1e-6: return im
        M = np.float32([[z, 0, self.cx * (1 - z)], [0, z, self.cy * (1 - z)]])
        return cv2.warpAffine(im, M, (self.W, self.H), flags=cv2.INTER_LINEAR, borderValue=0)

    def background(self, dark, f, z):
        """dark = existing dark stage; returns stage with light bg + slab body (under card)."""
        L = self.L(f)
        if L <= 0: return dark
        bg = dark * (1 - L) + self.light * L
        b = self._warp(self.back, z); a = b[..., 3:] * L
        return bg * (1 - a) + b[..., :3] * L

    def glass_front(self, x, f, z):
        L = self.L(f)
        if L <= 0: return x
        fr = self._warp(self.front, z); a = fr[..., 3:] * L
        return fr[..., :3] * L + x * (1 - a)

    def reflection(self, x, f, z):
        L = self.L(f)
        if L <= 0 or not self.refl_h: return x
        H, W = self.H, self.W; hh = self.refl_h
        b = int(round(self.cy + (self.bottom - self.cy) * z))
        hh = min(hh, H - b - 2)
        if hh < 30: return x
        src = x[b - hh:b][::-1]
        src = cv2.GaussianBlur(src, (0, 0), 2.2)
        fade = (np.linspace(1, 0, hh, dtype=np.float32) ** 2.2)[:, None, None] * self.c["reflect"] * L
        x = x.copy(); x[b:b + hh] = x[b:b + hh] * (1 - fade) + src * fade
        return x

    # ---- holographic shine, applied in card UV space to the boom face (premultiplied BGRA, card-rect sized)
    def shine_progress(self, f):
        for t0, t1 in self.c["shines"]:
            a, b = t0 * self.cfg["fps"], t1 * self.cfg["fps"]
            if a <= f <= b: return (f - a) / (b - a)
        return None

    def shine(self, face, f):
        p = self.shine_progress(f)
        if p is None: return face
        h, w = face.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        ang = np.deg2rad(self.c["shine_angle"])                      # band normal direction
        s = ((xx / w - 0.5) * np.cos(ang) * (w / h) + (yy / h - 0.5) * np.sin(ang))       # ~ -0.7..0.7 (in card heights)
        e = p * p * (3 - 2 * p)
        pos = -0.78 + 1.56 * e
        sig = self.c["shine_width"]
        env = np.sin(np.pi * p) ** 0.8                                # fade in/out so it never pops
        out = np.zeros((h, w, 3), np.float32)
        for ch, off in enumerate((-0.035, 0.0, 0.035)):                    # BGR: R trails, B leads -> prismatic edges
            col = 2 - ch
            band = np.exp(-((s - pos - off) / sig) ** 2)
            stripes = 0.72 + 0.28 * np.sin((s - pos) * 240 + ch * 2.1)
            out[..., ch] = band * stripes
        core = np.exp(-((s - pos) / (sig * 0.33)) ** 2)[..., None]
        rainbow = 0.5 + 0.5 * np.cos(2 * np.pi * ((s - pos) / (4 * sig))[..., None] + np.array([4.2, 2.1, 0.0], np.float32))   # BGR hue cycle
        add = (out * (0.55 + 0.45 * rainbow) * 255 * 0.55 + core * 255 * 0.45) * env * self.c["shine"]
        a = face[..., 3:]
        rgb = 255 - (255 - np.clip(face[..., :3], 0, 255)) * (255 - np.clip(add * a, 0, 255)) / 255
        return np.concatenate([rgb, a], 2)
