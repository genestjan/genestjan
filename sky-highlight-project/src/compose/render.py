import os, sys, json, argparse, subprocess, time
os.environ.setdefault("OMP_NUM_THREADS", "1")
import numpy as np, cv2
cv2.setNumThreads(1)
from .common import ROOT, timing
from .config import load
from .framing import Camera, OUT
from .grade import Grader
from .overlays import Seq, over
from . import fx, fx2
from .finale import Finale, ease
from .cardflip import Flip

AUDIO = f"{ROOT}/audio/stems/mix_norm.wav"

class Band:
    """Footage source: RIFE outputs, falling back to real/blended source plates when a frame has not been rendered yet."""
    def __init__(self): self.t = timing()["render"]; self.missing = []
    def get(self, f):
        p = f"{ROOT}/work/rife_full/out_{f:04d}.png"
        im = cv2.imread(p) if os.path.exists(p) else None
        if im is not None: return im
        self.missing.append(f)
        n, t = self.t[f]
        a = cv2.imread(f"{ROOT}/work/plate/f_{n:04d}.png")
        if t < 1e-6: return a
        b = cv2.imread(f"{ROOT}/work/plate/f_{n + 1:04d}.png")
        return cv2.addWeighted(a, 1 - t, b, t, 0)

def card_mask(sfx, W, H):
    """Interior of the card = region enclosed by the opaque card border (flood fill from outside on overlay alpha)."""
    A = None
    for name in ("FinaleFront", "FinaleBack"):
        s = Seq(name + sfx)
        if not s: continue
        a = s.get(659)[..., 3]
        A = a if A is None else np.maximum(A, a)
    if A is None: return None
    solid = (A > 0.5).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    ff = solid.copy(); mask = np.zeros((H + 2, W + 2), np.uint8)
    cv2.floodFill(ff, mask, (0, 0), 2)
    inside = (ff != 2).astype(np.float32)
    return cv2.GaussianBlur(inside, (0, 0), 2.5)

class Pipe:
    def __init__(self, cfg, aspect, args, tm):
        self.cfg, self.aspect, self.args = cfg, aspect, args
        self.W, self.H = OUT[aspect]; sfx = aspect
        self.cam = Camera(cfg, aspect)
        self.grader = Grader(cfg, self.W, self.H)
        self.path = fx.BallPath(cfg); self.trail = fx.Trail(cfg, self.cam, self.path)
        self.ov = {k: Seq(k + sfx) for k in ("Letterbox", "Badge", "Callout", "KineticText", "Impact", "FinaleBack", "FinaleFront")}
        for k, v in self.ov.items():
            if not v: print(f"[warn] overlay {k}{sfx} missing", flush=True)
        h2 = args.hero_2x and os.path.exists(f"{ROOT}/work/upscale/hero_rgba_2x.png")
        self.mask = card_mask(sfx, self.W, self.H) if (args.frames[1] > 450) else None
        self.fin = Finale(cfg, aspect, h2, self.mask) if (args.frames[1] > 450) else None
        self.flip = Flip(cfg, aspect, self.fin, h2) if self.fin else None
        self.stage = fx2.BoomStage(cfg, aspect, self.flip.rect, self.W, self.H) if self.flip else None
        self.spot_keys = np.array(cfg["spot"]["keys"])
        _p = json.load(open(f"{ROOT}/work/comp/props_{aspect}.json"))["config"]["impactPoint"]["portrait" if aspect == "916" else "landscape"]
        self.ip = (_p["x"] * self.W, _p["y"] * self.H)
        self.tc = json.load(open(f"{ROOT}/work/comp/track.json"))["frames"]
        self.proc = None
        self.pw, self.ph = (self.W // 2, self.H // 2) if args.preview else (self.W, self.H)

    def footage(self, f, band):
        cam, cfg = self.cam, self.cfg
        M = cam.matrix(f)
        img = cv2.warpAffine(band, M, (self.W, self.H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        t = f / cfg["fps"]
        a = float(np.interp(t, self.spot_keys[:, 0], self.spot_keys[:, 1]))
        sx, sy = cam.pt(f, self.tc[f])
        x = self.grader(img, f, (sx, sy - 0.05 * self.H, a))
        x = fx.bloom(x, f, cfg)
        x = self.trail.draw(x, f)
        x = fx.transition(x, f, cfg)
        x = np.clip(x, 0, 255)
        dx, dy = cam.shake[min(f, 449)]
        x = over(x, self.ov["Impact"].get(f, False), dx, dy)      # flash/shockwave under the bars
        if cfg["impact_f"] <= f < cfg["impact_f"] + cfg["impact_fx"]["len"]:
            b = cam.bb[f]; p0 = cam.pt(f, (b[0], b[1])); p1 = cam.pt(f, (b[2], b[3]))
            x = fx2.impact_fx(x, f, cfg, (self.ip[0] + dx, self.ip[1] + dy), (p0[0], p0[1], p1[0], p1[1]))
        x = over(x, self.ov["Letterbox"].get(f)); x = over(x, self.ov["Badge"].get(f, False)); x = over(x, self.ov["Callout"].get(f, False))
        x = over(x, self.ov["KineticText"].get(f, False))
        return x

    def finale(self, f):
        F = self.fin
        x = F.bg(f); x = F.rays(x, f); x = F.particles(x, f, False)
        x = over(x, self.ov["FinaleBack"].get(f))
        x = F.hero(x, f); x = F.particles(x, f, True)
        x = over(x, self.ov["FinaleFront"].get(f))
        x = over(x, self.ov["Letterbox"].get(f))
        return x

    def flip_stage(self, f):
        c, F, FL = self.cfg, self.fin, self.flip
        bgx = F.bg_dark(f); bgx = F.rays(bgx, f); bgx = F.particles(bgx, f, False)
        if f < c["flip_end_f"]:
            th = FL.theta(f)
            if th < 90: face = FL.silver_face(self.finale(f), self.mask); silver = True
            else: face = FL.boom_face(f, self.mask); silver = False
            x = FL.place(bgx, face, th, 1.0, silver)
        else:
            p = min(1.0, max(0.0, (f - c["boom_hit_f"]) / max(1, c["frames"] - 1 - c["boom_hit_f"])))
            z = c["boom"]["push"][0] + (c["boom"]["push"][1] - c["boom"]["push"][0]) * (p * p * (3 - 2 * p) * 0.5 + p * 0.5)
            S = self.stage
            face = S.shine(FL.boom_face(f, self.mask), f)            # holographic sweep, in card space
            x = FL.place(S.background(bgx, f, z), face, self.cfg["boom"]["flip"].get("rest_deg", 180.0), z, False)
            x = S.glass_front(x, f, z); x = S.reflection(x, f, z)    # acrylic slab over the card + soft floor reflection
            x = FL.hit(x, f, S.L(f)); x = FL.shake(x, f)
        x = F.particles(x, f, True)
        return x

    def frame(self, f, band):
        if f < self.cfg["footage_frames"]: x = self.footage(f, band)
        elif f < self.cfg["flip_start_f"]: x = self.finale(f)
        else: x = self.flip_stage(f)
        fa = fx.flash_alpha(f, self.cfg)
        if fa > 0: x = x * (1 - fa) + 255 * fa
        out = np.clip(x + 0.5, 0, 255).astype(np.uint8)
        if self.args.preview: out = cv2.resize(out, (self.pw, self.ph), interpolation=cv2.INTER_AREA)
        return out

    def open(self, path):
        a = self.args; full = a.frames == (0, N_FRAMES)
        c = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{self.pw}x{self.ph}", "-r", "60", "-i", "-"]
        if full: c += ["-i", AUDIO]
        c += ["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+bicubic,format=yuv420p",
              "-c:v", "libx264", "-preset", "fast" if a.preview else "slow", "-crf", "23" if a.preview else str(a.crf), "-profile:v", "high",
              "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
              "-threads", str(a.x264_threads), "-movflags", "+faststart", "-r", "60"]
        if full: c += ["-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-t", f"{END_S:.3f}", "-frames:v", str(N_FRAMES)]
        else: c += ["-an"]
        self.proc = subprocess.Popen(c + [path], stdin=subprocess.PIPE)

def main(argv=None):
    ap = argparse.ArgumentParser(description="SKY highlight compositor")
    ap.add_argument("--aspect", default="both", choices=["both", "916", "169"])
    ap.add_argument("--preview", action="store_true"); ap.add_argument("--config")
    ap.add_argument("--frames", default=None, help="a-b inclusive (partial renders skip audio)")
    ap.add_argument("--stills", help="write PNG stills of --frames into this dir instead of encoding (full res unless --preview)")
    ap.add_argument("--stills-step", type=int, default=1)
    ap.add_argument("--hero-2x", action=argparse.BooleanOptionalAction, default=True)
    ap.add_argument("--crf", type=int, default=15); ap.add_argument("--x264-threads", type=int, default=2)
    ap.add_argument("--out-dir", default=f"{ROOT}/output"); ap.add_argument("--suffix", default="")
    ap.add_argument("--require-all-footage", action="store_true")
    a = ap.parse_args(argv)
    global N_FRAMES, END_S
    t_ = timing(); N_FRAMES = int(t_["frames_total"]); END_S = float(t_["end_s"])
    lo, hi = [int(v) for v in a.frames.split("-")] if a.frames else (0, N_FRAMES - 1); a.frames = (lo, hi + 1)
    if a.frames[1] - a.frames[0] != 780 and a.frames != (0, 780) and not a.stills: pass
    cfg = load(a.config); tm = timing()
    band = Band()
    if a.require_all_footage:
        miss = [f for f in range(450) if not os.path.exists(f"{ROOT}/work/rife_full/out_{f:04d}.png")]
        if miss: sys.exit(f"RIFE frames missing: {len(miss)} (first {miss[:5]})")
    aspects = ["916", "169"] if a.aspect == "both" else [a.aspect]
    pipes = [Pipe(cfg, s, a, tm) for s in aspects]
    os.makedirs(a.out_dir, exist_ok=True)
    for p in pipes:
        if a.stills: os.makedirs(a.stills, exist_ok=True)
        else:
            nm = {"916": "9x16", "169": "16x9"}[p.aspect]
            p.open(f"{a.out_dir}/SKY_highlight_{nm}{'_preview' if a.preview else ''}{a.suffix}.mp4")
    t0 = time.time(); cached = None
    for f in range(*a.frames):
        b = None
        if f < cfg["footage_frames"]: b = band.get(f)
        for p in pipes:
            if a.stills:
                if (f - a.frames[0]) % a.stills_step == 0:
                    cv2.imwrite(f"{a.stills}/f{f:04d}_{p.aspect}.png", p.frame(f, b))
            else:
                p.proc.stdin.write(p.frame(f, b).tobytes())
        if f % 30 == 0: print(f"frame {f} {time.time() - t0:.0f}s", flush=True)
    for p in pipes:
        if p.proc: p.proc.stdin.close(); p.proc.wait()
    print(f"done in {time.time() - t0:.0f}s; fallback footage frames used: {len(band.missing)}", flush=True)
    return band.missing

if __name__ == "__main__": main()
