#!/usr/bin/env python3
"""Procedural, royalty-free audio stems for the 13 s sky-highlight film.

Everything is synthesised from maths (numpy/scipy); no samples are used.
Run:  .venv/bin/python audio/src/make_audio.py [--impact 6.0]

Outputs (48 kHz, 24-bit, stereo) in audio/stems/:
  drone heartbeat riser impact_boom kick_thud whoosh swell crowd ambience .wav
  mix.wav (pre-loudnorm), mix_norm.wav (-14 LUFS, <= -1 dBTP), mix_spectrum.png
Each stem starts at t=0 of its own file; MIX places it on the timeline.
"""
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
OUT = Path(__file__).resolve().parents[1] / "stems"

# ---------------------------------------------------------------- config
TIMELINE = dict(            # seconds
    hook_start=0.0, hook_end=2.0,
    windup_start=2.0, windup_end=5.5,
    impact=6.0,             # change this (or --impact) and impact-locked stems follow
    finale_start=7.5, total=13.0,
    heartbeat_start=0.5, heartbeat_bpm=(70.0, 110.0), heartbeat_silence=0.15,
    drone_fade_in=1.0, riser_len=2.5,
    crowd_start=7.6, crowd_end=12.5, ambience_end=7.5,
)
STEM_PEAK_DB = -3.0         # every stem is peak-normalised to this
MIX_GAIN_DB = dict(drone=-13, heartbeat=-9, riser=-10, impact_boom=0, kick_thud=-2,
                   whoosh=-9, swell=-8, crowd=-17, ambience=-24)
LOUDNORM = dict(I=-14.0, TP=-1.5, LRA=11.0)
EDGE_FADE = 0.003           # s, anti-click fade on hard cuts / starts

rng = np.random.default_rng(20260101)

# ---------------------------------------------------------------- helpers
def T(sec): return int(round(sec * SR))
def tt(n): return np.arange(n) / SR
def db(x): return 10 ** (x / 20)
def stereo(x): return np.column_stack([x, x]) if x.ndim == 1 else x

def fade(x, fin=0.0, fout=0.0):
    x = x.copy()
    if fin > 0:
        n = min(T(fin), len(x)); x[:n] *= (0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n))[:, None] if x.ndim == 2 else (0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n))
    if fout > 0:
        n = min(T(fout), len(x)); w = (0.5 + 0.5 * np.cos(np.pi * np.arange(n) / n))
        x[-n:] *= w[:, None] if x.ndim == 2 else w
    return x

def dcblock(x, f=15.0):
    return signal.sosfilt(signal.butter(1, f, "hp", fs=SR, output="sos"), x, axis=0)

def norm_peak(x, peak_db=STEM_PEAK_DB):
    return x * (db(peak_db) / max(np.max(np.abs(x)), 1e-12))

def svf(x, fc, q, mode="bp"):
    """Time-varying TPT state-variable filter (fc may be an array)."""
    fc = np.broadcast_to(fc, x.shape).astype(float)
    g = np.tan(np.pi * np.clip(fc, 20, SR * 0.45) / SR); k = 1.0 / q
    a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
    s1 = s2 = 0.0; out = np.empty_like(x)
    for n, (xn, A1, A2, A3) in enumerate(zip(x.tolist(), a1.tolist(), a2.tolist(), a3.tolist())):
        v3 = xn - s2; v1 = A1 * s1 + A2 * v3; v2 = s2 + A2 * s1 + A3 * v3
        s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
        out[n] = k * v1 if mode == "bp" else (v2 if mode == "lp" else xn - k * v1 - v2)
    return out

def bpf(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], "bp", fs=SR, output="sos"), x)

def lpf(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "lp", fs=SR, output="sos"), x)

def hpf(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "hp", fs=SR, output="sos"), x)

def make_ir(rt60, seed, damp=6000.0):
    r = np.random.default_rng(seed); n = T(rt60 * 1.1)
    t = tt(n); ir = r.standard_normal((n, 2)) * np.exp(-6.9078 * t / rt60)[:, None]
    ir[:, 0] = lpf(ir[:, 0], damp); ir[:, 1] = lpf(ir[:, 1], damp)
    ir *= np.minimum(1, t / 0.01)[:, None]               # 10 ms pre-delay-less onset ramp
    return ir / np.sqrt(np.sum(ir ** 2, axis=0, keepdims=True))

def reverb(x, rt60, wet, seed, length=None, damp=6000.0):
    x = stereo(x); ir = make_ir(rt60, seed, damp)
    n = length or len(x)
    w = np.column_stack([signal.fftconvolve(x[:, c], ir[:, c]) for c in range(2)])
    w = w[:n] if len(w) >= n else np.pad(w, ((0, n - len(w)), (0, 0)))
    d = np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]
    return d * (1 - wet) + w * wet * (np.sqrt(np.sum(d ** 2)) / max(np.sqrt(np.sum(w ** 2)), 1e-12))

def saw_add(f, fc, maxh=40, order=2):
    """Band-limited additive saw: f, fc are per-sample arrays; spectral rolloff at fc."""
    ph = 2 * np.pi * np.cumsum(f) / SR; y = np.zeros(len(f))
    kmax = int(min(maxh, 0.45 * SR / max(f.max(), 1)))
    for k in range(1, kmax + 1):
        g = 1.0 / (k * np.sqrt(1 + (k * f / fc) ** (2 * order)))
        y += np.sin(k * ph) * g * (k * f < 0.45 * SR)
    return y * (2 / np.pi)

def lfo(n, rate, phase=0.0):
    return np.sin(2 * np.pi * rate * tt(n) + phase)

# ---------------------------------------------------------------- stems
def make_drone(c):
    n = T(c["impact"]); t = tt(n)
    fc = 180 + 520 * (0.5 + 0.5 * lfo(n, 0.11, -1.2)) + 300 * (t / c["impact"])    # slow filter movement
    L = np.zeros(n); R = np.zeros(n)
    voices = [(55.0, 1.0), (82.41, 0.7), (110.0, 0.25)]                           # A1, E2, A2
    for f0, a in voices:
        for det, chan in [(-9, 0), (-3, 0), (4, 1), (10, 1), (0, 2)]:
            f = f0 * 2 ** ((det + 2.5 * lfo(n, 0.07 + 0.013 * abs(det), det)) / 1200)
            v = a * saw_add(f, fc * (1 + 0.1 * lfo(n, 0.05, det)), maxh=30)
            if chan == 0: L += v
            elif chan == 1: R += v
            else: L += 0.5 * v; R += 0.5 * v
    sub = np.sin(2 * np.pi * 27.5 * t) * 0.9                                       # A0 sub
    L += sub; R += sub
    # slow stereo drift
    pan = 0.12 * lfo(n, 0.05); L *= 1 - pan; R *= 1 + pan
    x = np.column_stack([L, R]) * (0.75 + 0.25 * t / c["impact"])[:, None]
    x = norm_peak(x)
    return fade(x, c["drone_fade_in"], EDGE_FADE)

def make_heartbeat(c):
    L = c["impact"] - c["heartbeat_start"]; n = T(L); y = np.zeros(n)
    b0, b1 = c["heartbeat_bpm"]; cut = L - c["heartbeat_silence"]
    def thump(f0, f1, dur, decay):
        m = T(dur); t = tt(m); f = f1 + (f0 - f1) * np.exp(-t / 0.03)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.35 * np.sin(4 * np.pi * np.cumsum(f) / SR)
        return s * np.exp(-t / decay) * np.minimum(1, t / 0.004)
    lub = thump(75, 52, 0.22, 0.05); dub = thump(85, 62, 0.18, 0.04) * 0.65
    t0 = 0.05
    while t0 < cut - 0.1:
        bpm = b0 + (b1 - b0) * t0 / L; period = 60 / bpm
        for off, snd in [(0.0, lub), (0.30 * period, dub)]:
            i = T(t0 + off)
            if t0 + off < cut - 0.05 and i + len(snd) < n: y[i:i + len(snd)] += snd
        t0 += period
    env = np.ones(n); m = T(0.02); end = T(cut)
    env[end:] = 0; env[end - m:end] = 0.5 + 0.5 * np.cos(np.pi * np.arange(m) / m)
    y = lpf(y * env, 400)
    x = np.column_stack([y, np.roll(y, 12)])      # tiny inter-channel offset for width
    return fade(norm_peak(x), 0.0, EDGE_FADE)

def make_riser(c):
    n = T(c["riser_len"]); t = tt(n); u = t / c["riser_len"]
    y = np.zeros(n)
    # Shepard-style tones: 8 octave-spaced partials gliding up one octave, bell-shaped loudness over log-f
    base = 55.0 * 2 ** (u * 1.0)
    for i in range(9):
        f = base * 2 ** i
        w = np.exp(-0.5 * ((np.log2(f) - np.log2(900.0)) / 1.6) ** 2)
        y += w * np.sin(2 * np.pi * np.cumsum(f) / SR + i)
        y += 0.4 * w * np.sin(2 * np.pi * np.cumsum(f * 1.004) / SR + 2 * i)      # detuned twin
    y /= 9
    # extra accelerating pitch-up whine
    fw = 300 * 2 ** (u * 3.2)
    y += 0.25 * np.sin(2 * np.pi * np.cumsum(fw) / SR) * u ** 2
    noise = rng.standard_normal(n)
    nz = [svf(noise, 250 * 2 ** (u * 5.0), 1.8, "bp") for _ in range(1)][0]
    nz2 = [svf(rng.standard_normal(n), 250 * 2 ** (u * 5.0) * 1.03, 1.8, "bp")][0]
    amp = u ** 2.2 * 0.9 + 0.1 * u
    L = (y + 1.6 * nz) * amp; R = (y + 1.6 * nz2) * amp
    x = norm_peak(np.column_stack([L, R]))
    return fade(x, 0.05, EDGE_FADE)

def make_impact_boom(c):
    n = T(1.6); t = tt(n)
    f = 35 + 45 * np.exp(-t / 0.22)                                   # 80 -> 35 Hz
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t / 0.55) * np.minimum(1, t / 0.002)
    body += 0.3 * np.sin(2 * ph + 0.5) * np.exp(-t / 0.2)             # warmth
    body = np.tanh(1.6 * body) / np.tanh(1.6)
    body *= np.where(t > 1.2, np.cos(0.5 * np.pi * np.clip((t - 1.2) / 0.4, 0, 1)), 1)   # 1.5 s tail ends cleanly
    m = T(0.012); tm = tt(m)
    click = hpf(rng.standard_normal(m), 1500) * np.exp(-tm / 0.003)
    y = body * 1.0; y[:m] += 0.9 * click
    x = reverb(np.column_stack([y, y]), 1.2, 0.18, 11, length=n)
    return fade(norm_peak(x), 0.0, 0.05)

def make_kick(c):
    n = T(0.35); t = tt(n)
    f = 60 + 90 * np.exp(-t / 0.02)                                   # ~150 -> 60 Hz
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.028) * np.where(t < 0.08, 1, np.exp(-(t - 0.08) / 0.01))
    snap = bpf(rng.standard_normal(n), 2000, 6000) * np.exp(-t / 0.005) * np.minimum(1, t / 0.0005)
    snap *= np.where(t < 0.015, 1, np.exp(-(t - 0.015) / 0.004))
    fp = 350 * (1 + 0.08 * np.exp(-t / 0.01))
    pock = np.sin(2 * np.pi * np.cumsum(fp) / SR) * np.exp(-t / 0.022)        # leather-ball "pock"
    thud = lpf(rng.standard_normal(n), 900) * np.exp(-t / 0.02) * 0.5          # air / leather slap
    y = 1.0 * body + 0.9 * snap + 0.7 * pock + thud
    y = np.tanh(1.2 * y)
    x = np.column_stack([y, np.roll(y, 5)])
    return fade(norm_peak(x), 0.0, 0.03)

def make_whoosh(c):
    n = T(0.6); t = tt(n); u = t / 0.6
    fc = 7000 * (400 / 7000) ** u                                       # high -> low
    nz = svf(rng.standard_normal(n), fc, 2.2, "bp")
    env = np.minimum(1, t / 0.03) ** 1.0 * np.exp(-2.2 * u)
    y = nz * env
    p = np.clip(u, 0, 1) * np.pi / 2                                    # equal-power pan L -> R
    x = np.column_stack([y * np.cos(p), y * np.sin(p)])
    return fade(norm_peak(x), 0.002, 0.08)

def make_swell(c):
    L = c["total"] - c["finale_start"]; n = T(L); t = tt(n)
    rel = L - 1.7                                                       # notes release, reverb rings on
    notes = [73.42, 110.0, 146.83, 185.0, 220.0, 293.66, 369.99, 440.0, 659.26]   # D2 A2 D3 F#3 A3 D4 F#4 A4 E5(9)
    amps  = [1.0, 0.8, 0.9, 0.7, 0.8, 0.7, 0.55, 0.5, 0.28]
    build = 2.5                                                         # 7.5 -> 10.0
    u = np.clip(t / build, 0, 1)
    fc = 600 + 4200 * u ** 1.5                                          # opens like brass/strings
    env = (u ** 2.2) * (0.85 + 0.15 * u)
    env *= np.where(t > rel, np.cos(0.5 * np.pi * np.clip((t - rel) / 0.5, 0, 1)) ** 2, 1)
    Lc = np.zeros(n); Rc = np.zeros(n)
    for ni, (f0, a) in enumerate(zip(notes, amps)):
        for vi, det in enumerate([-11, 0, 11]):                         # chorus voices
            vib = 3.5 * lfo(n, 0.45 + 0.17 * vi + 0.03 * ni, vi * 2.1 + ni)
            f = f0 * 2 ** ((det + vib) / 1200)
            v = a * saw_add(f, fc, maxh=24)
            pan = 0.5 + 0.35 * (vi - 1) + 0.04 * ((ni % 3) - 1)
            Lc += v * np.cos(pan * np.pi / 2); Rc += v * np.sin(pan * np.pi / 2)
    x = np.column_stack([Lc, Rc]) * env[:, None]
    x = norm_peak(x)
    x = reverb(x, 3.6, 0.55, 23, length=n, damp=5000)
    return fade(norm_peak(x), 0.01, 0.9)

def make_crowd(c):
    L = c["crowd_end"] - c["crowd_start"]; n = T(L); t = tt(n)
    out = []
    for ch in range(2):
        nz = rng.standard_normal(n)
        y = sum(a * bpf(nz, f * 0.8, f * 1.25) * (1 + 0.6 * lpf(rng.standard_normal(n), r) * 6)
                for f, a, r in [(550, 1.0, 5), (1400, 0.8, 7), (2800, 0.5, 9), (4200, 0.25, 11)])
        y *= 0.6 + 0.4 * lfo(n, 5.0 + ch * 0.7, ch)                     # applause/cheer flutter
        out.append(y)
    x = np.column_stack(out)
    env = np.minimum(1, t / 0.6) ** 2 * np.clip((L - t) / (L * 0.78), 0, 1) ** 1.5
    return fade(norm_peak(x * env[:, None]), 0.02, 0.05)

def make_ambience(c):
    n = T(c["ambience_end"]); t = tt(n); out = []
    for ch in range(2):
        nz = rng.standard_normal(n)
        pinkish = lpf(nz, 700) + 0.4 * lpf(nz, 150, 1)
        air = hpf(lpf(rng.standard_normal(n), 5500), 2500) * 0.08       # distant stadium air
        gust = 0.7 + 0.3 * lpf(rng.standard_normal(n), 0.4, 1) / 0.15
        out.append((pinkish * np.clip(gust, 0.3, 1.5) + air))
    x = np.column_stack(out)
    return fade(norm_peak(x), 0.8, 0.4)

STEMS = dict(drone=make_drone, heartbeat=make_heartbeat, riser=make_riser,
             impact_boom=make_impact_boom, kick_thud=make_kick, whoosh=make_whoosh,
             swell=make_swell, crowd=make_crowd, ambience=make_ambience)

def offsets(c):                                                         # timeline placement (s)
    return dict(drone=0.0, heartbeat=c["heartbeat_start"], riser=c["impact"] - c["riser_len"],
                impact_boom=c["impact"], kick_thud=c["impact"], whoosh=c["impact"],
                swell=c["finale_start"], crowd=c["crowd_start"], ambience=0.0)

# ---------------------------------------------------------------- mix & mastering
def write(path, x): sf.write(str(path), x.astype(np.float64), SR, subtype="PCM_24")

def build_mix(c, stems):
    mix = np.zeros((T(c["total"]), 2)); off = offsets(c)
    for k, x in stems.items():
        i = T(off[k]); j = min(i + len(x), len(mix))
        mix[i:j] += x[:j - i] * db(MIX_GAIN_DB[k])
    # soft limiter: linear below knee, tanh above, ceiling -1 dBFS
    ceil = db(-1.0); knee = 0.6 * ceil
    a = np.abs(mix); over = a > knee
    mix[over] = np.sign(mix[over]) * (knee + (ceil - knee) * np.tanh((a[over] - knee) / (ceil - knee)))
    mix -= mix.mean(axis=0, keepdims=True)                              # remove any DC
    return mix

def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True)

def loudnorm_two_pass(src, dst):
    p = LOUDNORM
    f1 = f"loudnorm=I={p['I']}:TP={p['TP']}:LRA={p['LRA']}:print_format=json"
    r = ff(["-i", str(src), "-af", f1, "-f", "null", "-"])
    m = json.loads(re.findall(r"\{[^{}]*\}", r.stderr, re.S)[-1])
    f2 = (f"loudnorm=I={p['I']}:TP={p['TP']}:LRA={p['LRA']}:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
          f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    r2 = ff(["-y", "-i", str(src), "-af", f2, "-ar", str(SR), "-c:a", "pcm_s24le", str(dst)])
    return m, r2.returncode

def ebur128(path):
    r = ff(["-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"])
    s = r.stderr[r.stderr.rfind("Summary:"):]
    g = lambda pat: float(re.search(pat, s).group(1))
    return dict(I=g(r"I:\s+(-?[\d.]+) LUFS"), LRA=g(r"LRA:\s+(-?[\d.]+) LU"), TP=g(r"Peak:\s+(-?[\d.]+) dBFS"))

# ---------------------------------------------------------------- checks
def run_checks(c, stems, mix_path, norm_path):
    res = []; ok = lambda name, passed, detail: res.append((name, passed, detail))
    mix, _ = sf.read(mix_path); nm, _ = sf.read(norm_path)
    imp = c["impact"]
    # clipping
    for nme, x in [("mix", mix), ("mix_norm", nm)]:
        ok(f"no clipping ({nme})", np.max(np.abs(x)) < 0.999 and int(np.sum(np.abs(x) >= 0.999)) == 0,
           f"sample peak {20*np.log10(np.max(np.abs(x))):.2f} dBFS")
    for k, x in stems.items():
        if np.max(np.abs(x)) >= 0.999: ok(f"stem clip {k}", False, "clips")
    # DC
    dc = np.abs(nm.mean(axis=0)).max()
    ok("no DC offset (mix_norm)", dc < 1e-3, f"mean L/R = {nm.mean(axis=0)}")
    sdc = max(np.abs(x.mean(axis=0)).max() for x in stems.values())
    ok("no DC offset (stems)", sdc < 2e-3, f"max stem mean {sdc:.2e}")
    # impact transient: 4 ms HP-filtered energy, 1 ms hop
    mono = hpf(nm.mean(axis=1), 1500, 4); w = T(0.004); h = T(0.001)
    e = np.array([np.sqrt(np.mean(mono[i:i + w] ** 2)) for i in range(0, len(mono) - w, h)]) + 1e-9
    pk = np.argmax(e) * h / SR
    de = np.diff(20 * np.log10(e)); onset = (np.argmax(de) + 1) * h / SR
    a0, a1 = int((imp - 0.05) * 1000), int((imp + 0.05) * 1000); lo = a0 + int(np.argmax(de[a0:a1]))
    onset = (lo + 1) * h / SR
    ok("impact transient at impact time", abs(pk - imp) < 0.02 and abs(onset - imp) < 0.02,
       f"global HF-energy peak at {pk:.3f}s; largest 1 ms onset jump within +-50 ms of impact {de[lo]:.1f} dB at {onset:.3f}s (impact {imp}s)")
    # loudest region
    rms = np.array([np.sqrt(np.mean(nm[i:i + T(0.1)] ** 2)) for i in range(0, len(nm) - T(0.1), T(0.05))])
    ok("impact is loudest moment", abs(np.argmax(rms) * 0.05 - imp) < 0.5, f"loudest 100 ms window at {np.argmax(rms)*0.05:.2f}s")
    # stem boundaries
    off = offsets(c)
    for k, x in stems.items():
        edge = max(np.abs(x[0]).max(), np.abs(x[-1]).max())
        ok(f"stem edges silent ({k})", edge < 1e-3, f"first/last sample max {edge:.2e}")
    # click scan on mix: biggest sample-to-sample step at each boundary vs local typical step
    d = np.abs(np.diff(mix, axis=0)).max(axis=1)
    worst = 0; where = ""
    for k, x in stems.items():
        for tb in {off[k], off[k] + len(x) / SR}:
            if tb <= 0.01 or tb >= c["total"] - 0.01 or abs(tb - imp) < 0.02: continue
            i = T(tb); seg = d[max(0, i - T(0.001)):i + T(0.001)].max()
            ctx = np.percentile(d[max(0, i - T(0.05)):i + T(0.05)], 99) + 1e-6
            r = seg / ctx
            if r > worst: worst, where = r, f"{k}@{tb:.2f}s"
    ok("no clicks at stem boundaries (mix)", worst < 3.0, f"worst step/context ratio {worst:.2f} ({where})")
    # isolated-click scan over the whole mix_norm: sample step vs local median step (impact +-20 ms excluded)
    from scipy.ndimage import median_filter
    dn = np.abs(np.diff(nm, axis=0)).max(axis=1); med = median_filter(dn, size=T(0.04), mode="nearest") + 1e-6
    r = dn / med; ii = T(imp); r[max(0, ii - T(0.02)):ii + T(0.02)] = 0
    ok("no isolated clicks anywhere (mix_norm)", r.max() < 40, f"worst step/local-median ratio {r.max():.1f} at {r.argmax()/SR:.3f}s; "
       f"impact-window max step {dn[max(0, ii - T(0.02)):ii + T(0.02)].max():.3f} (intentional transient)")
    return res

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--impact", type=float); a = ap.parse_args()
    c = dict(TIMELINE)
    if a.impact is not None: c["impact"] = a.impact
    OUT.mkdir(parents=True, exist_ok=True)
    stems = {}
    for k, fn in STEMS.items():
        stems[k] = stereo(fn(c))
        stems[k] = fade(dcblock(stems[k]), 0.001, EDGE_FADE); stems[k] = norm_peak(stems[k]); write(OUT / f"{k}.wav", stems[k])
        print(f"stem {k:12s} {len(stems[k])/SR:6.2f}s  peak {20*np.log10(np.abs(stems[k]).max()):.1f} dBFS  @ {offsets(c)[k]:.2f}s")
    mix = build_mix(c, stems); mp = OUT / "mix.wav"; write(mp, mix)
    npth = OUT / "mix_norm.wav"
    m, rc = loudnorm_two_pass(mp, npth)
    print("loudnorm pass 1 measured:", {k: m[k] for k in ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")}, "rc2", rc)
    print("mix      ebur128:", ebur128(mp)); en = ebur128(npth); print("mix_norm ebur128:", en)
    ff(["-y", "-i", str(npth), "-lavfi", "showspectrumpic=s=1600x800:legend=1:scale=log", "-frames:v", "1", str(OUT / "mix_spectrum.png")])
    res = run_checks(c, stems, mp, npth)
    res.append(("loudness ~ -14 LUFS", abs(en["I"] + 14) <= 1.0, f"{en['I']} LUFS"))
    res.append(("true peak <= -1 dBTP", en["TP"] <= -1.0, f"{en['TP']} dBTP"))
    res.append(("spectrogram written", (OUT / "mix_spectrum.png").exists(), str(OUT / "mix_spectrum.png")))
    for n_, p_, d_ in res: print(("PASS" if p_ else "FAIL"), "-", n_, "|", d_)
    sys.exit(0 if all(p for _, p, _ in res) else 1)

if __name__ == "__main__":
    main()
