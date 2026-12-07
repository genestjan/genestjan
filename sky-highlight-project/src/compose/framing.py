"""Subject track -> per-frame camera (crop centre, zoom) and the single band->output transform."""
import json, numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from .common import ROOT, timing

OUT = {"916": (1080, 1920), "169": (1920, 1080)}

class Camera:
    def __init__(self, cfg, aspect):
        self.cfg, self.aspect = cfg, aspect
        self.W, self.H = OUT[aspect]
        tr = json.load(open(f"{ROOT}/work/comp/track.json"))
        self.tc = np.array(tr["frames"]); self.bb = np.array(tr["bbox_frames"])
        self.bb[:, 1] += 0.10 * (self.bb[:, 3] - self.bb[:, 1]); self.bb[:, 3] += 25   # mask top includes hair/dust, bottom misses boots
        n = cfg["footage_frames"]
        ks = np.array(cfg["zoom_keys"]); zi = PchipInterpolator(ks[:, 0], ks[:, 1])
        f = np.arange(n); z = zi(f / cfg["fps"])
        if aspect == "169" and cfg["zoom_cap169"]:
            ph = self.W / cfg["letterbox169_aspect"]
            hgt = (self.bb[:, 3] - self.bb[:, 1]) * 1.0 + 30
            cap = np.maximum(1.0, 0.93 * ph / (hgt * 8 / 9))
            z = gaussian_filter1d(np.minimum(z, cap), 15, mode="nearest")
            z = np.maximum(1.0, np.minimum(z, cap * 1.01))
        p = cfg["punch"]; k = f - cfg["impact_f"]
        z = z * (1 + np.where(k >= 0, p["amount"] * np.exp(-np.maximum(k, 0) / p["tau"]), 0))
        self.z = z
        self.shake = self._shake()

    def _shake(self):
        s = self.cfg["shake"]; rng = np.random.default_rng(s["seed"]); n = self.cfg["footage_frames"]
        out = np.zeros((n, 2)); f0 = self.cfg["impact_f"]
        ph = rng.uniform(0, 6.28, 2)
        for i in range(s["len"] + 1):
            env = np.exp(-i * s["decay"]) * (1 if i else 1)
            out[f0 + i] = s["max_px"] * env * np.array([np.sin(i * s["freq"] * 3.0 + ph[0]), 0.8 * np.cos(i * s["freq"] * 3.1 + ph[1])])
            if i == 0: out[f0] = s["max_px"] * np.array([0.85, -0.6])
        return out * (self.W / 1080 if self.aspect == "916" else self.W / 1920)

    def params(self, f, shake=True):
        """returns (cx, cy, scale, dx, dy): out = (band - c) * scale + (W/2,H/2) + d"""
        f = min(f, self.cfg["footage_frames"] - 1)
        z = self.z[f]; s = 8 / 9 * z
        if self.aspect == "916": cw, ch = 1215 / z, 2160 / z
        else: cw, ch = 2160 / z, 1215 / z
        tx, ty = self.tc[f]
        mid_y = (self.bb[f, 1] + self.bb[f, 3]) / 2
        fx, fy = self.cfg["subject_frac"][self.aspect]
        cx = tx + (0.5 - fx) * cw
        cy = (mid_y if self.aspect == "169" else ty) + (0.5 - fy) * ch
        cx = float(np.clip(cx, cw / 2, 2160 - cw / 2)); cy = float(np.clip(cy, ch / 2, 2160 - ch / 2))
        d = self.shake[f] if shake else (0, 0)
        return cx, cy, s, float(d[0]), float(d[1])

    def matrix(self, f, shake=True):
        cx, cy, s, dx, dy = self.params(f, shake)
        return np.array([[s, 0, self.W / 2 - cx * s + dx], [0, s, self.H / 2 - cy * s + dy]], np.float64)

    def pt(self, f, p, shake=True):
        M = self.matrix(f, shake); return (M[0, 0] * p[0] + M[0, 2], M[1, 1] * p[1] + M[1, 2])
