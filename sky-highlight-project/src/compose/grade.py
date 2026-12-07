"""Moody stadium grade. Works on BGR uint8 -> float32 BGR (0..255)."""
import numpy as np, cv2

class Grader:
    def __init__(self, cfg, W, H, seed=11):
        g = cfg["grade"]; self.g = g; sp = cfg["spot"]; self.g_spot_sigma, self.spot_gain, self.spot_dim = sp["sigma"], sp["gain"], sp["dim"]; self.W, self.H = W, H
        x = np.linspace(0, 1, 256)
        b = np.clip(x * g.get("exposure", 1.0), 0, 1) ** g["gamma"]; s = b * b * (3 - 2 * b); y = b + g["contrast"] * (s - b)
        y = y - g["black"] * (1 - y) ** 3
        y = np.where(y > 0.86, 0.86 + 0.14 * np.tanh((y - 0.86) / 0.14), y)       # soft highlight roll-off, no clipping
        sh = (1 - y) ** 2
        R = y * (1 + g["highlight_warm"] * y) - 0.5 * g["shadow_cool"] * sh
        B = y * (1 - 0.5 * g["highlight_warm"] * y) + g["shadow_cool"] * sh
        G = y + 0.0 * sh
        lut = np.stack([B, G, R], 1)
        self.lut = (np.clip(lut, 0, 1) * 255 + 0.5).astype(np.uint8).reshape(256, 1, 3)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) / np.sqrt(2)
        self.vig = (1 - g["vignette"] * np.clip(r, 0, 1) ** 2.2)[..., None].astype(np.float32)
        rng = np.random.default_rng(seed)
        self.grain = []
        for _ in range(6):
            n = rng.standard_normal((H, W)).astype(np.float32)
            n = cv2.GaussianBlur(n, (0, 0), g["grain_size"]); n /= n.std()
            self.grain.append((n * g["grain"])[..., None])
        self.sw, self.sh_ = W // 4, H // 4
        yy, xx = np.mgrid[0:self.sh_, 0:self.sw].astype(np.float32)
        self.gx, self.gy = xx * 4, yy * 4

    def sat_map(self, img_u8):
        g = self.g
        small = cv2.resize(img_u8, (self.sw, self.sh_), interpolation=cv2.INTER_AREA)
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV).astype(np.float32)
        h, s, v = hsv[..., 0], hsv[..., 1] / 255, hsv[..., 2] / 255
        ramp = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
        mg = ramp(31, 36, h) * (1 - ramp(50, 56, h)) * ramp(0.30, 0.50, s) * ramp(0.35, 0.60, v)   # 70-100 deg (neon kit)
        mskin = ramp(0, 3, h) * (1 - ramp(14, 20, h)) * ramp(0.15, 0.3, s)
        mg = cv2.GaussianBlur(mg, (0, 0), 1.5)
        sf = 1 + (g["sat_green"] - 1) * mg + (g["sat_global"] - 1) * (1 - mg) * (1 - 0.8 * mskin)
        return cv2.resize(sf, (self.W, self.H), interpolation=cv2.INTER_LINEAR)[..., None]

    def __call__(self, img_u8, f, spot=None):
        """spot: (cx, cy, amount) in output px."""
        x = cv2.LUT(img_u8, self.lut)
        sf = self.sat_map(x)
        xf = x.astype(np.float32)
        lum = (0.114 * xf[..., 0] + 0.587 * xf[..., 1] + 0.299 * xf[..., 2])[..., None]
        xf = lum + (xf - lum) * sf
        m = self.vig
        if spot is not None and spot[2] > 1e-3:
            cx, cy, a = spot; sg = self.g_spot_sigma * self.H
            d2 = ((self.gx - cx) ** 2 + (self.gy - cy) ** 2) / (2 * sg * sg)
            k = np.exp(-d2)
            mult = 1 + a * (self.spot_gain * k - self.spot_dim * (1 - k))
            m = m * cv2.resize(mult, (self.W, self.H), interpolation=cv2.INTER_LINEAR)[..., None]
        xf = xf * m
        xf = np.where(xf > 205, 205 + 50 * np.tanh((xf - 205) / 50), xf)      # soft shoulder after the spotlight lift
        xf = xf + self.grain[(f // 2) % 6]
        return xf
