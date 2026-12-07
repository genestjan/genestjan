#!/usr/bin/env python
"""Build the retime map: output frame (60 fps) -> fractional source frame index n (30 fps source).

Constraint: s(360) == 117 exactly (impact at 6.000 s). Built by integrating a slope profile
v(f) = d s / d f (source frames per output frame; 0.5 == real time) BACKWARDS from f360, so the
impact lands exactly and s(0) falls out. Output frames >= 450 are "freeze" (hero frame chosen later).
Usage: python src/make_retime.py [--plot]
"""
import json, os, sys
import numpy as np

FPS_OUT, IMPACT_F, IMPACT_N = 60, 360, 117.0
FINALE_F, END_F = 450, 900
REAL = 0.5                       # slope at 1x real time
V_APPROACH = 0.75 * REAL         # f0..119: 0.75x
V_SLOW = 0.25 * REAL             # deep slow-mo: 0.25x speed = 8 output frames per source frame
APPR_END, TRANS_HALF = 120, 6    # approach->slow blend, smoothstep over f114..126
RAMP_START, RAMP_END = 348, 354  # SNAP: smoothstep V_SLOW -> REAL over 6 frames (0.1 s); 1x run-in n114..n117 = f354..f360
REAL_THRESH = 0.9 * REAL         # speed >= 0.9x: no interpolation, use real frame floor(s) (impact n117 first appears exactly at f360)
POST_REAL_END = 378              # n117..n126 at 1x (ball leaving), f360..378
POST_EASE = 12                   # frames to ease from 1x down to the follow-through slow-mo
S_END_TARGET = 138.0             # source position at f449 (plate extracted to n140; clip ends n157)

def ss(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)

def slope_pre(f):  # f may be float array (half-frame midpoints), f < 360
    f = np.asarray(f, float)
    v = np.full_like(f, V_APPROACH)
    v = np.where(f >= APPR_END - TRANS_HALF, V_APPROACH + (V_SLOW - V_APPROACH) * ss((f - (APPR_END - TRANS_HALF)) / (2 * TRANS_HALF)), v)
    v = np.where(f >= RAMP_START, V_SLOW + (REAL - V_SLOW) * ss((f - RAMP_START) / (RAMP_END - RAMP_START)), v)
    return v

def build():
    s = np.zeros(FINALE_F)
    s[IMPACT_F] = IMPACT_N
    for f in range(IMPACT_F - 1, -1, -1):              # backwards: s[f] = s[f+1] - v(f+0.5)
        s[f] = s[f + 1] - float(slope_pre(f + 0.5))
    for f in range(IMPACT_F, POST_REAL_END):           # 1x ball exit
        s[f + 1] = s[f] + REAL
    # post: slope eases REAL -> ve (smoothstep over POST_EASE frames) then holds ve to f449; ve solved so s[449] = target
    def post_v(k, ve): return REAL + (ve - REAL) * ss((k + 0.5) / POST_EASE)
    n_post = FINALE_F - 1 - POST_REAL_END
    lo, hi = 0.0, REAL
    for _ in range(60):
        ve = (lo + hi) / 2
        tot = sum(post_v(k, ve) for k in range(n_post))
        if s[POST_REAL_END] + tot > S_END_TARGET: hi = ve
        else: lo = ve
    for k in range(n_post):
        s[POST_REAL_END + 1 + k] = s[POST_REAL_END + k] + post_v(k, ve)
    assert np.all(np.diff(s) > 0), "not monotonic"
    assert abs(s[IMPACT_F] - IMPACT_N) < 1e-9
    return s, ve

def main():
    s, ve = build()
    v = np.append(np.diff(s), np.diff(s)[-1])          # forward slope per output frame
    fast = v >= REAL_THRESH - 1e-9
    nearint = np.abs(s - np.round(s)) < 1e-3
    render = []                                         # per output frame: [n_floor, t]; t == 0 -> real source frame (no RIFE)
    for f in range(FINALE_F):
        if fast[f]: render.append([int(np.floor(s[f] + 1e-6)), 0.0])
        elif nearint[f]: render.append([int(round(s[f])), 0.0])
        else: render.append([int(np.floor(s[f])), round(float(s[f] - np.floor(s[f])), 5)])
    frac = np.array([r[1] > 0 for r in render])
    seg = {"approach f0-119": (0, 120), "slow f120-347": (120, 348), "snap+1x run-in f348-359": (348, 360), "post f360-449": (360, 450)}
    out = {
        "fps_out": FPS_OUT, "impact_frame": IMPACT_F, "impact_s": IMPACT_F / FPS_OUT,
        "finale_start_s": FINALE_F / FPS_OUT, "end_s": END_F / FPS_OUT,
        "frames_total": END_F, "source_fps": 30, "source_index": "decode-order frame index n, fractional = interpolate between floor(n) and floor(n)+1 (t = n - floor(n))",
        "render": render, "real_frame_rule": "speed >= 0.9x -> floor(s), no interpolation",
        "source_pos": [round(float(x), 5) for x in s] + ["freeze"] * (END_F - FINALE_F),
        "hero_frame": "freeze",
        "silver_hold_end_s": 11.0, "flip_start_s": 11.0, "flip_end_s": 11.5, "boom_start_s": 11.5, "boom_hit_s": 11.6,
        "interpolated_frames_needed": int(frac.sum()),
        "interpolated_by_segment": {k: int(frac[a:b].sum()) for k, (a, b) in seg.items()},
        "design": {"approach_speed": 0.75, "slow_speed": 0.25, "snap_ramp_frames": [RAMP_START, RAMP_END], "real_frames_used": int((~frac).sum()),
                   "post_impact_end_slope": round(float(ve), 4)},
    }
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "work", "timing.json")
    json.dump(out, open(os.path.abspath(p), "w"), indent=1)
    print(f"s(0)={s[0]:.3f} s(120)={s[120]:.3f} s(340)={s[340]:.3f} s(348)={s[348]:.3f} s(360)={s[360]:.3f} s(378)={s[378]:.3f} s(449)={s[449]:.3f}")
    print("interpolated:", out["interpolated_frames_needed"], out["interpolated_by_segment"])
    if "--plot" in sys.argv:
        import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
        fig, ax = plt.subplots(2, 1, figsize=(11, 8), sharex=True)
        f = np.arange(FINALE_F)
        ax[0].plot(f, s, lw=1.5); ax[0].axvline(IMPACT_F, c="r", ls="--"); ax[0].plot([IMPACT_F], [IMPACT_N], "ro")
        ax[0].set_ylabel("source frame n"); ax[0].set_title("Retime map (output 60 fps)"); ax[0].grid(alpha=.3)
        ax[1].plot(f[:-1], np.diff(s) / REAL, lw=1.5); ax[1].axvline(IMPACT_F, c="r", ls="--")
        ax[1].set_ylabel("speed (x real time)"); ax[1].set_xlabel("output frame"); ax[1].grid(alpha=.3)
        for a in ax:
            for x in (120, 354, 450): a.axvline(x, c="gray", ls=":", lw=.8)
        fig.tight_layout(); fig.savefig(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "work", "rife_test", "retime_curve.png")), dpi=100)

if __name__ == "__main__":
    main()
