"""Prepare step: tracking, ball detection, bg shift, Callout anchors + Impact point -> props, render Callout/Impact overlays."""
import os, sys, json, subprocess, argparse
import numpy as np
from .common import ROOT
from .config import load
from .framing import Camera

def build_props(cfg, force_track=False):
    from . import track, ball, fx
    track.run(force=force_track)
    if not os.path.exists(f"{ROOT}/work/comp/ball.json"): ball.run()
    if not os.path.exists(f"{ROOT}/work/comp/bgshift.json"): fx.compute_bgshift()
    # fresh extraction of the live motion config (so graphics-agent changes are kept; only anchors/impactPoint are patched)
    subprocess.check_call(["npx", "esbuild", "src/config.ts", "--bundle", "--platform=node", "--format=cjs", f"--outfile={ROOT}/work/comp/_cfg.cjs", "--log-level=error"], cwd=f"{ROOT}/motion")
    subprocess.check_call(["node", "-e", f"const c=require('{ROOT}/work/comp/_cfg.cjs');require('fs').writeFileSync('{ROOT}/work/comp/config_live.json',JSON.stringify(c.config))"])
    live = json.load(open(f"{ROOT}/work/comp/config_live.json"))
    ball_j = json.load(open(f"{ROOT}/work/comp/ball.json"))
    contact = ball_j["117"]["c"]
    tc = json.load(open(f"{ROOT}/work/comp/track.json"))
    bb = np.array(tc["bbox_frames"]); fr = np.array(tc["frames"])
    t_in, t_out = live["timing"]["callout"]["in"], live["timing"]["callout"]["out"]
    props = {}
    for asp, key in (("916", "portrait"), ("169", "landscape")):
        cam = Camera(cfg, asp)
        kfs = []
        for f in range(int(t_in * 60) - 2, int(t_out * 60) + 4, 6):
            f = min(f, 449)
            x0, y0, x1, y1 = bb[f]
            p = cam.pt(f, (fr[f][0], y0 + 0.30 * (y1 - y0)), shake=False)
            kfs.append({"t": f / 60, "x": round(p[0] / cam.W, 4), "y": round(p[1] / cam.H, 4)})
        c = json.loads(json.dumps(live))
        c["anchors"][key] = kfs
        if asp == "169": c["bars"]["landscapeAspect"] = cfg["letterbox169_aspect"]
        ip = cam.pt(cfg["impact_f"], contact, shake=False)
        c["impactPoint"][key] = {"x": round(ip[0] / cam.W, 4), "y": round(ip[1] / cam.H, 4)}
        json.dump({"config": c}, open(f"{ROOT}/work/comp/props_{asp}.json", "w"))
        print(asp, "impact point", c["impactPoint"][key], "anchor0", kfs[0], "anchorN", kfs[-1])
    return live

def render(comp, rng, props, clean=True):
    out = f"{ROOT}/work/comp/ov/{comp}"
    if clean and os.path.isdir(out):
        for f in os.listdir(out): os.remove(f"{out}/{f}")
    cmd = ["npx", "remotion", "render", "src/index.ts", comp, out, "--sequence", "--image-format=png", f"--frames={rng}",
           "--browser-executable=/opt/pw-browsers/chromium", "--concurrency=2", "--log=error", f"--props={props}"]
    subprocess.check_call(cmd, cwd=f"{ROOT}/motion")

def main(argv):
    ap = argparse.ArgumentParser(); ap.add_argument("--config"); ap.add_argument("--props-only", action="store_true"); ap.add_argument("--retrack", action="store_true")
    a = ap.parse_args(argv)
    cfg = load(a.config)
    live = build_props(cfg, a.retrack)
    if a.props_only: return
    for asp in ("916", "169"):
        p = f"{ROOT}/work/comp/props_{asp}.json"
        render(f"Callout{asp}", f"{int(live['timing']['callout']['in']*60)-2}-{int(live['timing']['callout']['out']*60)+3}", p)
        render(f"Impact{asp}", f"{cfg['impact_f']}-{cfg['impact_f']+68}", p)
        render(f"Badge{asp}", "0-140", p)
        render(f"KineticText{asp}", f"{cfg['kinetic']['f0']}-{cfg['kinetic']['f1']}", p)
        render(f"Letterbox{asp}", "0-60", p)
        render(f"Letterbox{asp}", "440-520", p, clean=False)
