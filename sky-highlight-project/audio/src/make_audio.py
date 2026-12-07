#!/usr/bin/env python3
"""Procedural, royalty-free audio stems for the 15 s sky-highlight film.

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
    finale_start=7.5, total=15.0,
    silver_hold_end=11.0, flip_start=11.0, flip_end=11.5, boom_start=11.5, boom_hit=11.6,
    heartbeat_start=0.5, heartbeat_bpm=(70.0, 110.0), heartbeat_silence=0.15,
    drone_fade_in=1.0, riser_len=2.5,
    crowd_start=7.6, crowd_end=11.5, ambience_end=7.5,
    flip_pre=0.30, suck_len=0.35, ring_out=0.6,
    hook_hit=0.22,          # scroll-stopper: reverse swell 0 -> hook_hit, hit lands at hook_hit
    riser_gap=0.12,         # riser cuts to silence this long before impact
    roar_end=None,          # crowd roar fades out by flip_end unless set
    TEXT_POPS=[0.65, 2.7],  # Badge panel snaps ~0.65s, Callout tag ~2.7s (measured from overlay alpha); each gets a short swoosh that peaks at the pop
)
# Master timing: work/timing.json is the source of truth (defaults above are the fallback).
TIMING_JSON = Path(__file__).resolve().parents[2] / "work" / "timing.json"
TIMING_MAP = dict(impact_s="impact", finale_start_s="finale_start", silver_hold_end_s="silver_hold_end",
                  flip_start_s="flip_start", flip_end_s="flip_end", boom_start_s="boom_start",
                  boom_hit_s="boom_hit", end_s="total")

def load_timeline():
    c = dict(TIMELINE)
    try:
        d = json.loads(TIMING_JSON.read_text())
        for k, v in TIMING_MAP.items():
            if k in d: c[v] = float(d[k])
        print(f"timing: loaded {TIMING_JSON}")
    except (OSError, ValueError) as e:
        print(f"timing: {TIMING_JSON} unavailable ({e}); using built-in defaults")
    return c
STEM_PEAK_DB = -3.0         # every stem is peak-normalised to this
MIX_GAIN_DB = dict(drone=-13, heartbeat=-9, riser=-10, impact_boom=0, kick_thud=-2,
                   whoosh=-9, swell=-8, crowd=-17, ambience=-24,
                   flip=-10, boom2=+1.5, stab=-6, crowd2=-11,
                   hook_hit=-8, sub_drop=-3, roar=-16, text_pops=-14, shimmer=-11)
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
    cut = T(c["riser_len"] - c["riser_gap"])                            # cut to silence just before the drop
    x[cut:] = 0; x[cut - T(0.006):cut] *= np.linspace(1, 0, T(0.006))[:, None]
    return fade(x, 0.05, EDGE_FADE)

def make_impact_boom(c):
    n = T(1.6); t = tt(n)
    f = 30 + 60 * np.exp(-t / 0.10)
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
    L = c["boom_hit"] + 0.25 - c["finale_start"]; n = T(L); t = tt(n)   # runs just past the 2nd hit, fades under it
    notes = [73.42, 110.0, 146.83, 185.0, 220.0, 293.66, 369.99, 440.0, 659.26]   # D2 A2 D3 F#3 A3 D4 F#4 A4 E5(9)
    amps  = [1.0, 0.8, 0.9, 0.7, 0.8, 0.7, 0.55, 0.5, 0.28]
    build = 2.5                                                         # 7.5 -> 10.0
    u = np.clip(t / build, 0, 1)
    fc = 600 + 4200 * u ** 1.5                                          # opens like brass/strings
    env = (u ** 2.2) * (0.85 + 0.15 * u)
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
    # sustain, then duck ~-6 dB into the card flip (silver_hold_end -> flip_end), held until the boom
    d0 = c["silver_hold_end"] - c["finale_start"]; d1 = c["flip_end"] - c["finale_start"]
    s_ = np.clip((t - d0) / (d1 - d0), 0, 1); s_ = 0.5 - 0.5 * np.cos(np.pi * s_)
    x = x * (1 - 0.5 * s_)[:, None]
    return fade(norm_peak(x) * 1.0, 0.01, 0.25)

def make_crowd(c, L=None, attack=0.6, decay_frac=0.78, power=1.5):
    L = L or (c["crowd_end"] - c["crowd_start"]); n = T(L); t = tt(n)
    out = []
    for ch in range(2):
        nz = rng.standard_normal(n)
        y = sum(a * bpf(nz, f * 0.8, f * 1.25) * (1 + 0.6 * lpf(rng.standard_normal(n), r) * 6)
                for f, a, r in [(550, 1.0, 5), (1400, 0.8, 7), (2800, 0.5, 9), (4200, 0.25, 11)])
        y *= 0.6 + 0.4 * lfo(n, 5.0 + ch * 0.7, ch)                     # applause/cheer flutter
        out.append(y)
    x = np.column_stack(out)
    env = np.minimum(1, t / attack) ** 2 * np.clip((L - t) / (L * decay_frac), 0, 1) ** power
    return fade(norm_peak(x * env[:, None]), 0.02, 0.05)

def make_crowd2(c):                                   # wash returns louder after the boom, fades to the end
    return make_crowd(c, L=c["total"] - c["boom_hit"], attack=0.12, decay_frac=1.0, power=1.2)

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

def make_flip(c):
    """Card-flip swish: small riser into it, then a bright short whoosh panned L -> R over flip_start..flip_end."""
    pre = c["flip_pre"]; fl = c["flip_end"] - c["flip_start"]
    n = T(pre + fl + 0.05); t = tt(n); y = np.zeros(n); pan_sig = np.zeros(n)
    ir = T(pre); u = np.arange(ir) / ir
    riser = svf(rng.standard_normal(ir), 700 * 2 ** (u * 3.0), 2.0, "bp") * (u ** 2.0) * 0.45
    sw = n - ir; ts = np.arange(sw) / SR; us = np.clip(ts / fl, 0, 1)
    fc = 2500 * (11000 / 2500) ** us                                    # bright upward sweep
    swish = svf(rng.standard_normal(sw), fc, 1.6, "bp")
    env = np.exp(-0.5 * ((ts - 0.55 * fl) / (0.2 * fl)) ** 2)           # short bell, peak ~55% through the flip
    env *= np.minimum(1, ts / 0.02)
    y[:ir] += riser; y[ir:] += swish * env * 1.0
    p = np.concatenate([np.full(ir, 0.0), us]) * np.pi / 2              # equal-power pan, L -> R across the flip
    x = np.column_stack([y * np.cos(p), y * np.sin(p)])
    return fade(norm_peak(x), 0.01, 0.04)

def make_boom2(c):
    """Comic punch: reversed-cymbal suck (ends exactly at the hit) + sub boom + snappy transient."""
    sl = T(c["suck_len"]); n = sl + T(1.7); y = np.zeros((n, 2))
    # reversed cymbal: inharmonic metallic partials + HF noise, decaying forward, then time-reversed
    m = sl; tm = tt(m); r = np.random.default_rng(77)
    cym = hpf(r.standard_normal(m), 3500) * np.exp(-tm / 0.09)
    for f in (3170, 4330, 5770, 7210, 8660):
        cym += 0.15 * np.sin(2 * np.pi * f * tm + r.uniform(0, 6.28)) * np.exp(-tm / 0.1)
    cym = cym[::-1].copy()
    cym *= np.minimum(1, (m - np.arange(m)) / T(0.002))                 # 2 ms taper so it meets the hit cleanly
    sk = np.column_stack([cym, np.roll(cym, 9)]) * 0.35
    y[:sl] += sk
    # hit starts exactly at index sl
    nh = n - sl; t = tt(nh)
    f = 32 + 58 * np.exp(-t / 0.16); ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t / 0.5) * np.minimum(1, t / 0.0015)
    body += 0.35 * np.sin(2 * ph + 0.4) * np.exp(-t / 0.15)
    body = np.tanh(1.9 * body) / np.tanh(1.9)
    body *= np.where(t > 1.3, np.cos(0.5 * np.pi * np.clip((t - 1.3) / 0.4, 0, 1)), 1)
    mc = T(0.02); tc = tt(mc)
    click = hpf(r.standard_normal(mc), 1800) * np.exp(-tc / 0.004)
    pop_f = 190 * np.exp(-tc / 0.05) + 90
    pop = np.sin(2 * np.pi * np.cumsum(pop_f) / SR) * np.exp(-tc / 0.012)         # comic "pow" pitch drop
    snap = bpf(r.standard_normal(T(0.12)), 1500, 7000) * np.exp(-tt(T(0.12)) / 0.025)
    h = body.copy(); h[:mc] += 0.9 * click + 0.7 * pop; h[:len(snap)] += 0.5 * snap
    hit = reverb(np.column_stack([h, h]), 1.0, 0.15, 41, length=nh)
    y[sl:] += hit
    return fade(norm_peak(y), 0.0, 0.05)

def pluck_stack(freqs, dur, vel=1.0, bright=6000, att=0.006, rel=0.08, det=7):
    n = T(dur); t = tt(n); L = np.zeros(n); R = np.zeros(n)
    env = np.minimum(1, t / att) * np.where(t > dur - rel, np.cos(0.5 * np.pi * np.clip((t - (dur - rel)) / rel, 0, 1)) ** 2, 1)
    env *= 0.75 + 0.25 * np.exp(-t / 0.15)
    for k, f0 in enumerate(freqs):
        for vi, d in enumerate((-det, det)):
            f = np.full(n, f0 * 2 ** (d / 1200)); v = saw_add(f, np.full(n, bright), maxh=20)
            pan = 0.5 + (0.3 if vi else -0.3) + 0.03 * ((k % 3) - 1)
            L += v * np.cos(pan * np.pi / 2); R += v * np.sin(pan * np.pi / 2)
    return np.column_stack([L, R]) * env[:, None] * vel

def make_stab(c):
    """Bright triumphant D-major restatement: stab pattern, rising arpeggio, held chord, ring-out."""
    L = c["total"] - c["boom_hit"]; n = T(L); y = np.zeros((n, 2))
    D3, A3, D4, Fs4, A4, D5, Fs5, A5, D6 = 146.83, 220.0, 293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66
    chord = [D3, A3, D4, Fs4, A4, D5, Fs5]
    def put(t0, x):
        i = T(t0); j = min(i + len(x), n)
        if i < n: y[i:j] += x[:j - i]
    put(0.0, pluck_stack(chord, 0.42, 1.0))                              # restatement hit
    for t0, vel in [(0.25, 0.7), (0.5, 0.85), (0.875, 0.8), (1.0, 0.9)]:  # syncopated stabs
        put(t0, pluck_stack([A3, D4, Fs4, A4, D5], 0.16, vel))
    arp = [D4, Fs4, A4, D5, Fs5, A5, D6, A5]                             # rising arpeggio, 16ths at 0.125 s
    for i, f in enumerate(arp):
        put(1.25 + 0.125 * i, pluck_stack([f, f * 2], 0.2, 0.55 + 0.05 * i, bright=8000))
    put(2.25, pluck_stack(chord + [D6], L - 2.25, 1.0, rel=0.3))         # final held chord, rings out
    y = reverb(y, 1.8, 0.28, 59, length=n, damp=7000)
    return norm_peak(y)

def make_hook_hit(c):
    """Scroll-stopper: reversed noise/tone swell into a short punchy hit at hook_hit (<= 0.3 s)."""
    h = c["hook_hit"]; r = np.random.default_rng(101); n = T(h + 0.8); y = np.zeros((n, 2))
    m = T(h); tm = tt(m)
    sw = bpf(r.standard_normal(m), 1200, 9000) * np.exp(-tm / 0.07)
    sw += 0.6 * np.sin(2 * np.pi * np.cumsum(300 * 2 ** (-tm / h * 2.5)) / SR) * np.exp(-tm / 0.09)
    sw = sw[::-1].copy() * np.minimum(1, (m - np.arange(m)) / T(0.002))   # reversed: swells up, ends on the hit
    y[:m] += np.column_stack([sw, np.roll(sw, 7)]) * 0.6
    nh = n - m; t = tt(nh)
    f = 45 + 110 * np.exp(-t / 0.03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16) * np.minimum(1, t / 0.001)
    body = np.tanh(1.5 * body)
    tick = bpf(r.standard_normal(nh), 2500, 9000) * np.exp(-t / 0.012)
    air = hpf(r.standard_normal(nh), 5000) * np.exp(-t / 0.05) * 0.25
    hit = body + 0.7 * tick + air
    y[m:] += reverb(np.column_stack([hit, np.roll(hit, 5)]), 0.5, 0.12, 103, length=nh)
    return fade(norm_peak(y), 0.0, 0.1)

def make_sub_drop(c):
    """Sub-bass drop exactly at impact: pitch-falling sine, the weight under the kick/boom."""
    n = T(1.8); t = tt(n)
    f = 30 + 60 * np.exp(-t / 0.10)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.3) * np.minimum(1, t / 0.0015)
    y += 0.25 * np.sin(4 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.15)
    y = np.tanh(1.4 * y) / np.tanh(1.4)
    y *= np.where(t > 1.4, np.cos(0.5 * np.pi * np.clip((t - 1.4) / 0.4, 0, 1)), 1)
    return fade(norm_peak(np.column_stack([y, y])), 0.0, 0.05)

def make_roar(c):
    """Crowd roar: formant-filtered noise + cheer bursts, swells after impact, fades under the card flip."""
    end = c["roar_end"] or c["flip_end"]; L = end - c["impact"]; n = T(L); t = tt(n); u = t / L
    r = np.random.default_rng(202); out = []
    fade_start = c["silver_hold_end"] - 1.5 - c["impact"]
    env = np.minimum(1, t / 2.5) ** 2 * np.clip((L - t) / (L - fade_start), 0, 1) ** 1.5
    for ch in range(2):
        nz = r.standard_normal(n)
        body = sum(a * bpf(nz, f * 0.7, f * 1.3) for f, a in [(350, 0.8), (800, 1.0), (1700, 0.7), (3200, 0.35)])
        bursts = np.zeros(n)                                              # cheer bursts, denser as it builds
        for tk in np.sort(r.uniform(0.3, L, int(14 * L))):
            if r.uniform() > 0.25 + 0.75 * min(1, tk / 3.0): continue
            w = r.uniform(0.12, 0.4); i = T(tk); k = min(T(2 * w), n - i)
            bursts[i:i + k] += r.uniform(0.4, 1.0) * np.sin(np.pi * np.arange(k) / max(k, 1)) ** 2
        cheer = bpf(r.standard_normal(n), 900, 3500) * bursts
        out.append((body * (0.55 + 0.45 * lpf(r.standard_normal(n), 3, 1) * 6) + 1.3 * cheer) * env)
    return fade(norm_peak(np.column_stack(out)), 0.02, 0.1)

def make_text_pops(c):
    """Full-length track holding a short swoosh at each TEXT_POPS time (peaks on the pop, tiny tick after)."""
    n = T(c["total"]); y = np.zeros((n, 2)); r = np.random.default_rng(303)
    for k, tp in enumerate(c["TEXT_POPS"]):
        pre = 0.28; post = 0.10; m = T(pre + post); ts = tt(m); u = ts / (pre + post)
        fc = 500 * (9000 / 500) ** np.clip(ts / pre, 0, 1)                # rising sweep into the pop
        sw = svf(r.standard_normal(m), fc, 2.0, "bp")
        env = np.where(ts < pre, (ts / pre) ** 2.0, np.exp(-(ts - pre) / 0.025)) * np.minimum(1, ts / 0.005)
        sw *= env
        i0 = T(tp - pre); a = max(0, -i0); sw = sw[a:]; i0 = max(i0, 0); j = min(i0 + len(sw), n)
        pan = 0.5 + 0.2 * (1 if k % 2 else -1); p = np.clip(u[a:] * 0 + pan, 0, 1) * np.pi / 2
        y[i0:j] += (np.column_stack([sw * np.cos(p), sw * np.sin(p)]))[:j - i0]
    return norm_peak(y)

def make_shimmer(c):
    """Holo-card sparkle: bright upward noise sweep plus pentatonic glass pings, starting on boom_hit."""
    n = T(2.0); t = tt(n); r = np.random.default_rng(404); u = t / 2.0
    fc = 2500 * (13000 / 2500) ** np.clip(t / 1.0, 0, 1)
    nz = [svf(r.standard_normal(n), fc * (1 + 0.02 * ch), 3.0, "bp") for ch in range(2)]
    env = np.minimum(1, t / 0.01) * np.exp(-(t / 0.7) ** 2) * 0.5
    y = np.column_stack([nz[0] * env, nz[1] * env])
    freqs = [1174.66, 1479.98, 1760.0, 2349.3, 2959.96, 3520.0, 4698.6]
    for tk in np.sort(r.uniform(0.0, 1.5, 22)):
        f = r.choice(freqs); i = T(tk); k = min(T(0.5), n - i); tp = tt(k)
        ping = (np.sin(2 * np.pi * f * tp) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tp)) * np.exp(-tp / 0.12) * np.minimum(1, tp / 0.001)
        ping *= (1.0 - 0.6 * tk / 1.5) * r.uniform(0.4, 1.0); pan = r.uniform(0.1, 0.9)
        y[i:i + k, 0] += ping * np.cos(pan * np.pi / 2); y[i:i + k, 1] += ping * np.sin(pan * np.pi / 2)
    return fade(norm_peak(hpf(y, 900)), 0.0, 0.3)

STEMS = dict(drone=make_drone, heartbeat=make_heartbeat, riser=make_riser,
             impact_boom=make_impact_boom, kick_thud=make_kick, whoosh=make_whoosh,
             swell=make_swell, crowd=make_crowd, ambience=make_ambience,
             flip=make_flip, boom2=make_boom2, stab=make_stab, crowd2=make_crowd2,
             hook_hit=make_hook_hit, sub_drop=make_sub_drop, roar=make_roar,
             text_pops=make_text_pops, shimmer=make_shimmer)

def offsets(c):                                                         # timeline placement (s)
    return dict(drone=0.0, heartbeat=c["heartbeat_start"], riser=c["impact"] - c["riser_len"],
                impact_boom=c["impact"], kick_thud=c["impact"], whoosh=c["impact"],
                swell=c["finale_start"], crowd=c["crowd_start"], ambience=0.0,
                flip=c["flip_start"] - c["flip_pre"], boom2=c["boom_hit"] - c["suck_len"],
                stab=c["boom_hit"], crowd2=c["boom_hit"],
                hook_hit=0.0, sub_drop=c["impact"], roar=c["impact"], text_pops=0.0, shimmer=c["boom_hit"])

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
    mix = mix[:T(c["total"])]
    n = T(c["ring_out"]); w = np.cos(0.5 * np.pi * np.arange(n) / n) ** 2   # clean ring-out to silence
    mix[-n:] *= w[:, None]; mix[-1] = 0
    return mix

def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True)

def loudnorm_two_pass(src, dst, c_total):
    p = LOUDNORM
    f1 = f"loudnorm=I={p['I']}:TP={p['TP']}:LRA={p['LRA']}:print_format=json"
    r = ff(["-i", str(src), "-af", f1, "-f", "null", "-"])
    m = json.loads(re.findall(r"\{[^{}]*\}", r.stderr, re.S)[-1])
    f2 = (f"loudnorm=I={p['I']}:TP={p['TP']}:LRA={p['LRA']}:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
          f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    r2 = ff(["-y", "-i", str(src), "-af", f2, "-ar", str(SR), "-c:a", "pcm_s24le", str(dst)])
    x, _ = sf.read(str(dst)); N = T(c_total)
    x = x[:N] if len(x) >= N else np.pad(x, ((0, N - len(x)), (0, 0)))
    write(dst, x)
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
    # onset detection: 4 ms HP-filtered energy, 1 ms hop; largest 1 ms jump within +-50 ms of each expected hit
    mono = hpf(nm.mean(axis=1), 1500, 4); w = T(0.004); h = T(0.001)
    e = np.array([np.sqrt(np.mean(mono[i:i + w] ** 2)) for i in range(0, len(mono) - w, h)]) + 1e-9
    de = np.diff(20 * np.log10(e))
    for nme, tx in [("impact", imp), ("second hit", c["boom_hit"])]:
        a0, a1 = int((tx - 0.05) * 1000), int((tx + 0.05) * 1000); lo = a0 + int(np.argmax(de[a0:a1]))
        onset = (lo + 1) * h / SR
        ok(f"{nme} onset within +-5 ms of {tx:.3f}s", abs(onset - tx) <= 0.005,
           f"onset {onset:.3f}s (jump {de[lo]:.1f} dB), error {1000*(onset-tx):+.1f} ms")
    ok("duration exact", len(nm) == T(c["total"]) and len(mix) == T(c["total"]),
       f"mix {len(mix)} / mix_norm {len(nm)} samples (expected {T(c['total'])})")
    ok("ends in silence", np.abs(nm[-1]).max() < 1e-4 and np.sqrt(np.mean(nm[-T(0.01):] ** 2)) < 1e-3,
       f"last sample {np.abs(nm[-1]).max():.1e}; fade over final {c['ring_out']} s")
    rms = np.array([np.sqrt(np.mean(nm[i:i + T(0.1)] ** 2)) for i in range(0, len(nm) - T(0.1), T(0.05))])
    ok("a hit is the loudest moment", min(abs(np.argmax(rms) * 0.05 - imp), abs(np.argmax(rms) * 0.05 - c["boom_hit"])) < 0.5,
       f"loudest 100 ms window at {np.argmax(rms)*0.05:.2f}s")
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
            if tb <= 0.01 or tb >= c["total"] - 0.01 or abs(tb - imp) < 0.02 or abs(tb - c["boom_hit"]) < 0.02: continue
            i = T(tb); seg = d[max(0, i - T(0.001)):i + T(0.001)].max()
            ctx = np.percentile(d[max(0, i - T(0.05)):i + T(0.05)], 99) + 1e-6
            r = seg / ctx
            if r > worst: worst, where = r, f"{k}@{tb:.2f}s"
    ok("no clicks at stem boundaries (mix)", worst < 3.0, f"worst step/context ratio {worst:.2f} ({where})")
    # isolated-click scan over the whole mix_norm: sample step vs local median step (impact +-20 ms excluded)
    from scipy.ndimage import median_filter
    dn = np.abs(np.diff(nm, axis=0)).max(axis=1); med = median_filter(dn, size=T(0.04), mode="nearest") + 1e-6
    r = dn / med; ii = T(imp); jj = T(c["boom_hit"])
    for q in (ii, jj): r[max(0, q - T(0.02)):q + T(0.02)] = 0
    ok("no isolated clicks anywhere (mix_norm)", r.max() < 40, f"worst step/local-median ratio {r.max():.1f} at {r.argmax()/SR:.3f}s; "
       f"hit windows (+-20 ms) excluded as intentional transients")
    return res

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--impact", type=float); a = ap.parse_args()
    c = load_timeline()
    if a.impact is not None: c["impact"] = a.impact
    OUT.mkdir(parents=True, exist_ok=True)
    stems = {}
    for k, fn in STEMS.items():
        stems[k] = stereo(fn(c))
        stems[k] = fade(dcblock(stems[k]), 0.001, EDGE_FADE); stems[k] = norm_peak(stems[k]); write(OUT / f"{k}.wav", stems[k])
        print(f"stem {k:12s} {len(stems[k])/SR:6.2f}s  peak {20*np.log10(np.abs(stems[k]).max()):.1f} dBFS  @ {offsets(c)[k]:.2f}s")
    mix = build_mix(c, stems); mp = OUT / "mix.wav"; write(mp, mix)
    npth = OUT / "mix_norm.wav"
    m, rc = loudnorm_two_pass(mp, npth, c["total"])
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
