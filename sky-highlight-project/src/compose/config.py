"""All tunables for the compositor. Override any key with a JSON file (--config path) deep-merged on top."""
import copy, json
from .common import ROOT

DEFAULT = {
    "fps": 60, "frames": 900, "footage_frames": 450, "band": 2160,
    # ---- framing ----
    "zoom_keys": [[0.0, 1.00], [2.0, 1.08], [5.5, 1.12], [13.0, 1.12]],   # (seconds, zoom) beat1 push-in, beat2 gentle, beat3 hold
    "punch": {"amount": 0.025, "tau": 5.0},                                  # small zoom punch at impact
    "subject_frac": {"916": [0.58, 0.48], "169": [0.55, 0.50]},                  # where the tracked subject sits in the (uncovered) frame
    "letterbox169_aspect": 2.0,
    "zoom_cap169": True,                                                      # keep head+feet inside the letterboxed picture in 16:9
    # ---- grade ----
    "grade": {"exposure": 0.97, "gamma": 1.0, "contrast": 0.30, "black": 0.0, "shadow_cool": 0.035, "highlight_warm": 0.05,
              "sat_global": 0.94, "sat_green": 1.12, "vignette": 0.20, "grain": 2.6, "grain_size": 0.7},
    "spot": {"gain": 0.65, "dim": 0.06, "sigma": 0.20, "keys": [[0.0, 0.75], [2.0, 1.0], [5.6, 1.0], [6.4, 0.8], [7.4, 0.6]]},
    # ---- impact ----
    "impact_f": 360,
    "shake": {"len": 13, "max_px": 12.0, "seed": 7, "freq": 0.85, "decay": 0.28},
    "bloom": {"peak": 0.12, "tau": 4.0, "thr": 0.55},
    "impact_fx": {"len": 8, "lines": 0.9, "n_lines": 64, "r_in": 0.20, "line_decay": 0.8, "flash": 0.55, "flash_len": 5},   # speed lines + neon flash, f360..f367
    "kinetic": {"f0": 230, "f1": 330},
    "trail": {"f_start": 360, "f_end": 420, "length": 24, "width": 20.0, "core": 5.0, "glow": 1.0},
    # ---- transition ----
    "transition": {"start": 438, "peak": 450, "decay": 14, "whip_px": 220, "flash_peak": 0.86, "gain": 0.8},   # flash_peak/gain cap the whip white-out (<=2 frames above mean 235)
    # ---- finale (per aspect). hero placed by pivot (fractions of frame) and height (fraction of frame height) ----
    "finale": {
        "bg_zoom": [1.00, 1.03], "hero_zoom": [1.00, 1.07],
        "916": {"hero_h_frac": 0.28, "pivot": [0.50, 0.51], "plate_crop_cy": 0.5},
        "169": {"hero_h_frac": 0.355, "pivot": [0.50, 0.605], "plate_crop_cy_full": 1930},
        "light_dir": [-0.6, -0.8],          # direction TOWARDS the light (x right, y down): from upper left
        "rim": 0.55, "shadow": 0.45,
        "rays": 0.30, "particles": 70,
        "silver": {"lift": 0.18, "gain": 0.82, "gamma": 0.85, "tint": [1.03, 1.0, 0.97]},   # BGR tint
    },
    "boom": {"push": [1.00, 1.04], "hero_h_card": 0.68, "pivot_card": [0.53, 0.61], "hero_pop": [0.92, 1.03], "hero_push": 1.06,
             "flip": {"overshoot_deg": 5.0, "distance": 2.6, "darken": 0.40}, "hit": {"flash": 0.85, "flash_frames": 6, "shake_px": 7.0, "burst": 0.8}},
    "boom_fx": {"slab_pad": 0.036, "shadow": 0.38, "glass": 0.30, "gloss": 0.075, "reflect": 0.20, "fade_extra": 4,
                "shines": [[11.8, 12.6], [13.5, 14.3]], "shine": 0.9, "shine_angle": 38.0, "shine_width": 0.085},
    "hero_2x": False,
}

def deep(a, b):
    for k, v in b.items():
        if isinstance(v, dict) and isinstance(a.get(k), dict): deep(a[k], v)
        else: a[k] = v
    return a

def load(path=None):
    c = copy.deepcopy(DEFAULT)
    if path: deep(c, json.load(open(path)))
    t = json.load(open(f"{ROOT}/work/timing.json")); fps = t["fps_out"]
    c["fps"] = fps; c["frames"] = int(t["frames_total"]); c["end_s"] = float(t["end_s"])
    c["impact_f"] = int(t["impact_frame"])
    c["finale_start_f"] = int(round(t["finale_start_s"] * fps))
    c["silver_end_f"] = int(round(t.get("silver_hold_end_s", t["end_s"]) * fps))
    c["flip_start_f"] = int(round(t.get("flip_start_s", t["end_s"]) * fps)); c["flip_end_f"] = int(round(t.get("flip_end_s", t["end_s"]) * fps))
    c["boom_start_f"] = int(round(t.get("boom_start_s", t["end_s"]) * fps)); c["boom_hit_f"] = int(round(t.get("boom_hit_s", t["end_s"]) * fps))
    return c
