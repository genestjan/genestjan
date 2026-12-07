"""Bloom, ball trail, transition."""
import json, numpy as np, cv2
from scipy.interpolate import CubicSpline
from .common import ROOT, timing

def bloom(img, f, cfg):
    b = cfg["bloom"]; k = f - cfg["impact_f"]
    if k < 0 or k > 40: return img
    amt = b["peak"] * np.exp(-k / b["tau"])
    if amt < 0.01: return img
    H, W = img.shape[:2]
    sm = cv2.resize(img, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    hi = np.clip(sm - b["thr"] * 255, 0, None) * (1 / (1 - b["thr"]))
    # also lift everything a touch (exposure kick)
    bl = 0.65 * cv2.GaussianBlur(hi, (0, 0), 9) + 0.35 * cv2.GaussianBlur(hi, (0, 0), 3)
    bl = cv2.resize(bl, (W, H), interpolation=cv2.INTER_LINEAR)
    bl *= np.array([0.92, 1.0, 1.06], np.float32)  # BGR: warm
    return img + bl * amt

class BallPath:
    """Ball centre as a function of source position s=n+t in band coords, with background-shift compensation."""
    def __init__(self, cfg):
        b = json.load(open(f"{ROOT}/work/comp/ball.json"))
        ns = [n for n in range(116, 127) if str(n) in b]
        P = np.array([b[str(n)]["c"] for n in ns])
        self.n0, self.n1 = ns[0], ns[-1]
        self.cs = CubicSpline(ns, P, bc_type="natural")
        self.v_end = P[-1] - P[-2]
        self.P_end = P[-1]
        sh = json.load(open(f"{ROOT}/work/comp/bgshift.json"))
        ks = sorted(int(k) for k in sh); self.sk = np.array(ks); self.sv = np.array([sh[str(k)] for k in ks])
    def D(self, s):
        return np.array([np.interp(s, self.sk, self.sv[:, 0]), np.interp(s, self.sk, self.sv[:, 1])])
    def P(self, s):
        if s > self.n1: return self.P_end   # ball has left the frame: freeze head (trail then collapses and fades)
        return self.cs(max(s, self.n0))
    def hist(self, s_hist, s_cur):
        """position of ball at source pos s_hist expressed in frame coords of s_cur"""
        return self.P(s_hist) + self.D(s_hist) - self.D(s_cur)

def compute_bgshift(ref=117):
    """Background content displacement frame n -> ref frame, via phase correlation on the static upper band."""
    out = {}
    def g(n):
        im = cv2.imread(f"{ROOT}/work/plate/f_{n:04d}.png", 0)[100:760, :]
        return cv2.resize(im, (1080, 330), interpolation=cv2.INTER_AREA).astype(np.float32)
    r = g(ref)
    win = cv2.createHanningWindow((1080, 330), cv2.CV_32F)
    for n in range(112, 141):
        (dx, dy), _ = cv2.phaseCorrelate(g(n), r, win)
        out[str(n)] = [dx * 2, dy * 2]
    json.dump(out, open(f"{ROOT}/work/comp/bgshift.json", "w"))
    return out

class Trail:
    def __init__(self, cfg, cam, path):
        self.cfg, self.cam, self.path = cfg, cam, path
        t = timing()["render"]; self.s = [a + b for a, b in t]
        self.scale = cam.W / 1080 if cam.aspect == "916" else cam.W / 1920

    def draw(self, img, f):
        c = self.cfg["trail"]
        if f < c["f_start"] or f > c["f_end"]: return img
        fade = float(np.clip((c["f_end"] - f) / 30.0, 0, 1))
        H, W = img.shape[:2]; h2, w2 = H // 2, W // 2
        core = np.zeros((h2, w2, 3), np.float32); body = np.zeros((h2, w2, 3), np.float32)
        L = c["length"]; sc = self.scale
        green = np.array([60, 240, 166], np.float32) / 255; white = np.ones(3, np.float32)
        pts = []
        for a in range(0, L + 1):
            ff = f - a
            if ff < c["f_start"]: break
            p = self.path.hist(self.s[ff], self.s[f])
            pts.append((a, self.cam.pt(f, p)))
        # head glow
        for (a0, p0), (a1, p1) in zip(pts[:-1], pts[1:]):
            k = a0 / L
            wid = (c["width"] * (1 - k) ** 0.9 + 2.0) * sc / 2
            wc = (c["core"] * (1 - k) ** 0.9 + 0.8) * sc / 2
            m = np.clip(a0 / 9.0, 0, 1); col = white * (1 - m) + green * m
            al = (1 - k) ** 1.4
            q0 = (int(p0[0] / 2 * 16), int(p0[1] / 2 * 16)); q1 = (int(p1[0] / 2 * 16), int(p1[1] / 2 * 16))
            cv2.line(body, q0, q1, (col * al).tolist(), max(1, int(round(wid))), cv2.LINE_AA, 4)
            cv2.line(core, q0, q1, ((0.6 * col + 0.4 * white) * al).tolist(), max(1, int(round(wc))), cv2.LINE_AA, 4)
        if pts:
            hx, hy = pts[0][1]
            cv2.circle(core, (int(hx / 2 * 16), int(hy / 2 * 16)), int(14 * sc / 2), (1, 1, 1), -1, cv2.LINE_AA, 4)
            cv2.circle(body, (int(hx / 2 * 16), int(hy / 2 * 16)), int(34 * sc / 2), (0.8, 1.0, 0.8), -1, cv2.LINE_AA, 4)
        glow = 1.1 * cv2.GaussianBlur(body, (0, 0), 14 * sc / 2) + 0.9 * cv2.GaussianBlur(body, (0, 0), 5 * sc / 2) + 0.9 * body + 1.0 * core
        glow = cv2.resize(glow, (W, H), interpolation=cv2.INTER_LINEAR)
        add = glow * 255 * c["glow"] * fade
        # screen blend: 255 - (255-a)(255-b)/255 keeps highlights from clipping hard
        return 255 - (255 - np.clip(img, 0, 255)) * (255 - np.clip(add, 0, 255)) / 255

def transition(img, f, cfg):
    t = cfg["transition"]
    if f < t["start"] or f > t["peak"]: return img
    p = (f - t["start"]) / (t["peak"] - t["start"])
    p = p * p * (3 - 2 * p)
    H, W = img.shape[:2]
    kx = int(t["whip_px"] * p * (W / 1080 if H > W else W / 1920)) | 1
    if kx > 3:
        h2 = cv2.resize(img, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        ker = np.zeros((1, kx // 2 | 1), np.float32); ker[:] = 1.0 / ker.shape[1]
        h2 = cv2.filter2D(h2, -1, ker, borderType=cv2.BORDER_REFLECT)
        blurred = cv2.resize(h2, (W, H), interpolation=cv2.INTER_LINEAR)
        img = img * (1 - p) + blurred * p
    img = img * (1 + t.get("gain", 1.2) * p ** 2)
    return img

def flash_alpha(f, cfg):
    t = cfg["transition"]
    pk = t.get("flash_peak", 1.0)   # cap so the whip never sits at pure white for more than ~2 frames
    if f < t["start"] + 4: return 0.0
    if f <= t["peak"]: return pk * float(((f - (t["start"] + 4)) / (t["peak"] - t["start"] - 4)) ** 2.2)
    k = (f - t["peak"]) / t["decay"]
    return pk * float(max(0.0, 1 - k) ** 2)
