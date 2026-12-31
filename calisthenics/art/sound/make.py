"""Builds every sound of the game, from recorded instruments (CC0) and synthesis.

    python -I art/sound/make.py        (needs numpy and ffmpeg with libmp3lame; run from calisthenics/)

Writes public/media/sound/*.mp3, content/sounds.json and the measured table in art/sound/README.md.
The source recordings are listed in sources.json and are downloaded to a cache outside the repo
(CALIS_SOUND_CACHE, default ~/.cache/calis-sound-sources), checked against their sha256, and only ever read as audio.
All melodies and rhythms below were written for this game.
"""
import hashlib, json, os, re, subprocess, tempfile, urllib.parse, zlib
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / 'public' / 'media' / 'sound'
CACHE = Path(os.environ.get('CALIS_SOUND_CACHE', Path.home() / '.cache' / 'calis-sound-sources'))
SR, SEED, PAD = 44100, 20261231, 22050      # PAD: 0.5 s of the loop itself, before and after
CEIL = 10 ** (-2.2 / 20)                    # sample ceiling before mp3, which overshoots a little
MANIFEST = json.loads((HERE / 'sources.json').read_text())

def rng(name): return np.random.default_rng([SEED, zlib.crc32(name.encode())])
def sec(s): return int(round(s * SR))
def hz(m): return 440 * 2 ** ((m - 69) / 12)

# ---------------------------------------------------------------- recordings
def fetch(item):
    lib = MANIFEST['libraries'][item['lib']]
    to = CACHE / (item['sha256'][:16] + '.wav')
    if not to.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        subprocess.run(['curl', '-sfL', '--retry', '3', '-o', str(to) + '.part', lib['raw'] + urllib.parse.quote(item['path'])], check=True)
        os.replace(str(to) + '.part', to)
    if hashlib.sha256(to.read_bytes()).hexdigest() != item['sha256']:
        raise SystemExit(f"checksum of {item['path']} does not match sources.json")
    return to

def decode(path, channels=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(channels), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).T.astype(np.float64)

_loaded = {}
def rec(item):
    """A recording from its first audible moment, with its loudest half second at a fixed level."""
    key = item['path']
    if key not in _loaded:
        x = decode(fetch(item))
        a = np.abs(x).max(0)
        x = x[:, max(0, int(np.argmax(a > .03 * a.max())) - 64):]
        n = sec(.5)
        power = max(np.mean(x[:, i:i + n] ** 2) for i in range(0, max(1, min(x.shape[1], sec(3)) - n), n // 4))
        _loaded[key] = x * (.1 / np.sqrt(power))
    return _loaded[key]

def group(name): return [i for i in MANIFEST['files'] if i['group'] == name]
def one_of(name): return rec(group(name)[0])

def resample(x, ratio):
    """Cubic interpolation. ratio above 1 makes it higher and shorter."""
    n = int((x.shape[1] - 3) / ratio)
    p = np.arange(n) * ratio
    i = p.astype(int)
    f = p - i
    a, b, c, d = x[:, np.maximum(i - 1, 0)], x[:, i], x[:, i + 1], x[:, i + 2]
    return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))

def note(instrument, midi, seconds=None, attack=.004, release=.08):
    item = min(group(instrument), key=lambda i: abs(i['midi'] - midi))
    x = resample(rec(item), 2 ** ((midi - item['midi']) / 12))
    if seconds is not None: x = x[:, :sec(seconds + release)]
    return env(x, attack, release)

def env(x, attack=.004, release=.05):
    x = x.copy()
    a, r = min(sec(attack), x.shape[-1]), min(sec(release), x.shape[-1])
    if a: x[..., :a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r: x[..., -r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return x

# ---------------------------------------------------------------- mixing
def buf(seconds): return np.zeros((2, sec(seconds)))

def put(out, x, at, gain=1., pan=0., wrap=False):
    """Adds x at `at` seconds. With wrap, what runs past the end comes back at the start, so a loop has no seam."""
    x = np.atleast_2d(x)
    if x.shape[0] == 1: x = np.vstack([x, x])
    x = x * (gain * np.array([min(1, 1 - pan), min(1, 1 + pan)]))[:, None]
    n, s = out.shape[1], sec(at)
    if wrap:
        for k in range(0, x.shape[1], n):
            part = x[:, k:k + n]
            idx = (np.arange(part.shape[1]) + s + k) % n
            out[:, idx] += part
    else:
        e = min(n, s + x.shape[1])
        if e > s: out[:, s:e] += x[:, :e - s]

def shape(x, low=None, high=None, order=2):
    """Smooth filter in the frequency domain. Circular, so a loop stays a loop."""
    n = x.shape[-1]
    f = np.fft.rfftfreq(n, 1 / SR)
    h = np.ones_like(f)
    if high: h *= 1 / np.sqrt(1 + (high / np.maximum(f, 1e-6)) ** (2 * order))
    if low: h *= 1 / np.sqrt(1 + (f / low) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x) * h, n)

def room(x, seconds, wet, name, loop, damp=5000):
    """Reverb: noise that dies away. In a loop the tail wraps round; otherwise the sound must have room left at its end."""
    r = rng('room-' + name)
    n = x.shape[1] if loop else x.shape[1] + sec(seconds)
    m = min(sec(seconds), n)
    t = np.arange(m) / SR
    ir = r.standard_normal((2, m)) * np.exp(-6.9 * t / seconds)
    ir[:, :sec(.012)] = 0
    ir = shape(ir, low=damp, high=180)
    ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:, :x.shape[1]]
    return x + wet * y

def limit(x, ceiling, loop):
    """A gain curve that keeps |x| under the ceiling. For loops it is worked out over three rounds."""
    y = np.concatenate([x, x, x], 1) if loop else x
    need = np.minimum(1, ceiling / np.maximum(np.abs(y).max(0), 1e-12))
    w = sec(.008) | 1
    held = np.lib.stride_tricks.sliding_window_view(np.pad(need, w // 2, mode='edge'), w)
    held = np.concatenate([held[i:i + 100000].min(1) for i in range(0, len(need), 100000)])
    k = np.hanning(w + 2)[1:-1]
    g = np.convolve(np.pad(held, w // 2, mode='edge'), k / k.sum(), 'valid')
    return g[x.shape[1]:2 * x.shape[1]] if loop else g

# ---------------------------------------------------------------- synthesis
def noise(name, seconds): return rng(name).standard_normal(sec(seconds))

def svf(x, freq, q=1.2, kind='band'):
    """A filter whose frequency moves, sample by sample."""
    f = 2 * np.sin(np.pi * np.minimum(np.broadcast_to(freq, x.shape), SR / 6) / SR)
    low = band = 0.
    out = np.empty_like(x)
    damp = 1 / q
    for i, (v, k) in enumerate(zip(x.tolist(), f.tolist())):
        low += k * band
        high = v - low - damp * band
        band += k * high
        out[i] = band if kind == 'band' else low if kind == 'low' else high
    return out

def curve(seconds, *points):
    """A line through (time 0..1, value) points."""
    t = np.linspace(0, 1, sec(seconds))
    return np.interp(t, [p[0] for p in points], [p[1] for p in points])

def thump(f0, f1, seconds, decay, drive=1.5):
    """A falling sine, pushed into harmonics that a phone speaker can play."""
    t = np.arange(sec(seconds)) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 18)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)
    return env(np.tanh(s * drive) / np.tanh(drive), .002, .05)

def clicks(name, seconds, count, decay, low, high):
    """Stone: many small hard knocks, thick at first and thinning out."""
    r = rng(name)
    out = np.zeros(sec(seconds))
    for k in range(count):
        at = 0 if k == 0 else int(sec(min(seconds * .9, r.exponential(decay))))
        m = sec(r.uniform(.004, .03))
        c = r.standard_normal(m) * np.exp(-np.arange(m) / (m / 5))
        c = shape(np.pad(c, (0, 256)), low=r.uniform(low * 1.5, high), high=low, order=2)
        e = min(len(out), at + len(c))
        out[at:e] += c[:e - at] * (1 if k == 0 else r.uniform(.15, .7))
    return out / np.abs(out).max()

# ---------------------------------------------------------------- music
HOME_S = 24.0       # 8 bars of 4 at 80 BPM
def home():
    out, beat = buf(HOME_S), .75
    #        root, chord tones for the harp                      pad notes
    bars = [(41, [53, 60, 65, 69, 72, 69, 65, 60], [53, 57, 60]),      # F
            (45, [57, 60, 64, 69, 72, 69, 64, 60], [52, 57, 60]),      # Am
            (46, [58, 62, 65, 70, 74, 70, 65, 62], [53, 58, 62]),      # Bb
            (41, [53, 57, 60, 65, 69, 65, 60, 57], [53, 57, 60]),      # F
            (38, [50, 57, 62, 65, 69, 65, 62, 57], [53, 57, 62]),      # Dm
            (46, [58, 62, 65, 70, 74, 70, 65, 62], [53, 58, 62]),      # Bb
            (43, [55, 58, 62, 65, 70, 65, 62, 58], [53, 58, 62]),      # Gm7
            (36, [48, 55, 60, 65, 67, 64, 60, 55], [52, 55, 60])]      # Csus to C
    r = rng('home')
    for b, (root, arp, pad) in enumerate(bars):
        at = b * 4 * beat
        for k, m in enumerate(arp):
            put(out, note('harp', m, 2.6, release=.6), at + k * beat / 2 + r.uniform(0, .012), .75 if k % 4 == 0 else .48, -.3 + .08 * k, True)
        for j, m in enumerate(pad):
            inst = 'cello' if j == 0 else 'viola' if j == 2 else 'cello'
            put(out, note(inst, m, 4 * beat, attack=.9, release=1.1), at - .25, .2, [-.35, .1, .35][j], True)
        put(out, note('bass', root if root >= 36 else root + 12, 1.6, release=.4), at, .55, 0, True)
        put(out, note('bass', (root if root >= 36 else root + 12) + 7, 1.2, release=.3), at + 2 * beat, .28, 0, True)
    # the horn's song: (bar, beat, length in beats, note)
    for bar, when, length, m in [(0, 0, 2, 60), (0, 2, 1, 57), (0, 3, 1, 60), (1, 0, 3, 64), (1, 3, 1, 62), (2, 0, 2, 62), (2, 2, 2, 65),
                                 (3, 0, 3.5, 60), (4, 0, 2, 57), (4, 2, 2, 62), (5, 0, 3, 65), (5, 3, 1, 62), (6, 0, 2, 58),
                                 (6, 2, 2, 62), (7, 0, 2, 60), (7, 2, 1.8, 55)]:
        put(out, note('horn', m, length * beat * .97, attack=.12, release=.35), (bar * 4 + when) * beat, .3, .12, True)
    return room(shape(out, high=45, low=9000), 2.4, .32, 'home', True)

PROLOGUE_S = 28.0   # 16 heartbeats of 1.75 s
def prologue():
    n = sec(PROLOGUE_S)
    t = np.arange(n) / SR
    out = buf(PROLOGUE_S)
    r = rng('prologue')
    # A drone on D. Every frequency and swell fits a whole number of times into the loop.
    for m, level in [(38, 1.), (45, .5), (50, .34), (57, .16), (62, .09), (69, .05)]:
        for side in (0, 1):
            f = round(hz(m) * PROLOGUE_S + (side - .5) * 2) / PROLOGUE_S
            swell = .72 + .28 * np.sin(2 * np.pi * r.integers(1, 5) * t / PROLOGUE_S + r.uniform(0, 6.3))
            out[side] += .022 * level * swell * np.sin(2 * np.pi * f * t + r.uniform(0, 6.3))
    for at, m in [(0, 50), (14, 50)]:
        put(out, note('cello', m, 13, attack=5, release=5), at, .16, -.2 if at else .2, True)
    air = shape(r.standard_normal((2, n)), low=700, high=200)
    out += air * (.006 * (.6 + .4 * np.sin(2 * np.pi * 2 * t / PROLOGUE_S)))
    def beat_sound(level):
        s = thump(95, 52, .35, .09, 2.5)
        knock = shape(noise('heart', .35) * np.exp(-np.arange(sec(.35)) / sec(.018)), low=600, high=140)
        return (s + .35 * knock) * level
    for k in range(16):
        put(out, beat_sound(.2), k * 1.75 + .4, 1, 0, True)
        put(out, beat_sound(.13), k * 1.75 + .72, 1, 0, True)
    far = buf(PROLOGUE_S)
    put(far, shape(env(one_of('bell_d4')[:, :sec(9)], .004, 3), low=2200), 11.4, .2, .35, True)
    out = shape(out, high=38) + room(far, 5, 1.6, 'far', True, 2500) * .7
    return room(out, 3.5, .25, 'prologue', True, 3000)

BEAT, SLAB_S = .6, 28.8      # 100 BPM, 12 bars of 4
SLAB_ROOTS = [38, 38, 34, 36, 38, 38, 43, 33, 34, 36, 38, 38]     # Dm Dm Bb C | Dm Dm Gm A | Bb C Dm Dm
SLAB_CHORDS = [[50, 53, 57], [50, 53, 57], [50, 53, 58], [52, 55, 60], [50, 53, 57], [50, 53, 57],
               [50, 55, 58], [49, 52, 57], [50, 53, 58], [52, 55, 60], [50, 53, 57], [50, 53, 57]]
def growl(midi, seconds):
    """A driven saw: the bass you still hear on a phone."""
    t = np.arange(sec(seconds)) / SR
    f = hz(midi)
    s = sum(np.sin(2 * np.pi * f * h * t) / h for h in range(1, 14))
    return env(np.tanh(2.6 * s) * np.exp(-t / (seconds * .9)), .006, .06)

def slab():
    pulse, drums, full = buf(SLAB_S), buf(SLAB_S), buf(SLAB_S)
    r = rng('slab')
    for b, root in enumerate(SLAB_ROOTS):
        at = b * 4 * BEAT
        low = root + 12 if root < 36 else root
        for k in range(8):
            accent = k in (0, 3, 6)
            t = at + k * BEAT / 2
            put(pulse, note('bass', low, .5, release=.1), t, .62 if accent else .3, 0, True)
            put(pulse, note('spic', low + 12, .28, release=.08), t + r.uniform(0, .008), .42 if accent else .2, -.25 if k % 2 else .25, True)
        put(pulse, shape(growl(low, BEAT * 3.6), low=520, high=70), at, .06, 0, True)

        for when, g in [(0, 1.), (1.5, .5), (2, .8), (3.5, .4)]:
            put(drums, one_of('bd_hard' if when == 0 else 'bd_mid')[:, :sec(1.4)], at + when * BEAT, .75 * g, 0, True)
        for when in (1, 3):
            put(drums, one_of('tom' if when == 1 else 'tom2')[:, :sec(1)], at + when * BEAT, .5, -.3 if when == 1 else .3, True)
        for k in (1, 3, 5, 6, 7):
            put(drums, one_of('muted' if k % 4 == 1 else 'muted2')[:, :sec(.5)], at + k * BEAT / 2, .2, .4, True)
        if b % 4 == 3:
            for k, when in enumerate((2.5, 2.75, 3, 3.25, 3.5, 3.75)):
                put(drums, one_of('frame' if k % 2 else 'tom')[:, :sec(.6)], at + when * BEAT, .22 + .07 * k, -.4 + .16 * k, True)

        tuba = root if root >= 41 else root + 12
        put(full, note('tuba', tuba, BEAT * 1.9, attack=.04, release=.15), at, .36, .15, True)
        put(full, note('tuba', tuba, BEAT * 1.4, attack=.03, release=.15), at + 2.5 * BEAT, .28, .15, True)
        put(full, shape(growl(low, BEAT * 1.8), low=1400, high=150), at, .07, 0, True)
        for j, m in enumerate(SLAB_CHORDS[b]):
            put(full, note('viola', m + 12, BEAT * 3.8, attack=.25, release=.35), at, .12, [-.5, 0, .5][j], True)
            put(full, note('trombone', m, BEAT * .8, attack=.02, release=.15), at + 1.5 * BEAT, .13, [-.35, -.2, -.05][j], True)
    # the melody: (bar, beat, length, note). Three phrases of four bars: ask, ask higher, answer.
    tune = [(0, 0, 1.5, 50), (0, 1.5, .5, 53), (0, 2, 1, 52), (0, 3, 1, 45), (1, 0, 3, 50),
            (2, 0, 1.5, 53), (2, 1.5, .5, 55), (2, 2, 2, 53), (3, 0, 3.5, 52),
            (4, 0, 1.5, 57), (4, 1.5, .5, 60), (4, 2, 1, 58), (4, 3, 1, 53), (5, 0, 3, 57),
            (6, 0, 2, 58), (6, 2, 1, 57), (6, 3, 1, 55), (7, 0, 3.5, 57),
            (8, 0, 2, 62), (8, 2, 2, 58), (9, 0, 2, 60), (9, 2, 2, 55), (10, 0, 1, 57), (10, 1, 1, 52), (10, 2, 1.8, 53), (11, 0, 3, 50)]
    for bar, when, length, m in tune:
        at = (bar * 4 + when) * BEAT
        put(full, note('horn', m, length * BEAT * .95, attack=.035, release=.18), at, .62, -.1, True)
        put(full, note('trombone', m, length * BEAT * .9, attack=.05, release=.15), at, .2, .2, True)
    return [room(shape(x, high=40, low=11000), 1.8, w, 'slab', True, 4000) for x, w in [(pulse, .14), (drums, .24), (full, .28)]]

def lift():
    out = buf(8.0)
    # Bb, then C, then home on F: each wider and louder than the last.
    for at, length, notes, g in [(0, 1.9, [46, 53, 58, 62], .22), (1.7, 2.2, [48, 55, 60, 64, 67], .3), (3.7, 3.3, [41, 53, 60, 65, 69, 72], .42)]:
        for j, m in enumerate(notes):
            inst = 'cello' if m < 62 else 'viola'
            put(out, note(inst, m, length, attack=1.3 if at < 3 else .5, release=1.0), at, g, -.5 + j / (len(notes) - 1))
    for at, m, length, g in [(1.7, 60, 2, .25), (2.7, 64, 1.1, .3), (3.7, 65, 2.9, .5), (3.7, 57, 2.9, .34), (3.7, 72, 2.9, .24)]:
        put(out, note('horn', m, length, attack=.3, release=.9), at, g, .15)
    put(out, note('tuba', 41, 2.8, attack=.1, release=1), 3.7, .35, 0)
    for k, m in enumerate([53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81]):
        put(out, note('harp', m, 2, release=.5), 2.5 + k * .092, .26 + .025 * k, -.6 + .1 * k)
    cresc = one_of('cresc')
    peak = int(np.argmax(np.convolve(np.abs(cresc).max(0)[::64], np.ones(200), 'same'))) * 64
    put(out, env(cresc[:, max(0, peak - sec(3.6)):peak + sec(1.8)], 1.5, 1.5), max(0, 3.7 - min(peak / SR, 3.6)), .35)
    put(out, one_of('bd_hard')[:, :sec(2.5)], 3.7, .9)
    out = room(shape(out, high=40), 2.6, .34, 'lift', False)
    return env(out * curve(8, (0, .3), (.46, 1), (.62, .9), (1, .55)), .02, 1.6)

def gift():
    out = buf(3.6)
    for k, (m, g) in enumerate([(53, .5), (60, .5), (65, .55), (69, .6), (72, .7)]):
        put(out, note('harp', m, 2.6, release=.8), .02 + k * .13, g, -.4 + .2 * k)
    put(out, note('chime_C5', 84, 2.4, release=.8), .68, .34, .2)
    put(out, note('chime_A4', 81, 2.4, release=.8), .7, .25, -.2)
    for m in (53, 57, 60):
        put(out, note('cello', m, 2.2, attack=.8, release=1), .2, .14, (m - 57) / 8)
    return env(room(out, 1.8, .26, 'gift', False), .004, .9)

# ---------------------------------------------------------------- effects (mono)
def mono(x): return np.atleast_2d(x).mean(0)
def mix(seconds, *layers):
    out = np.zeros(sec(seconds))
    for x, at, g in layers:
        x = mono(x)
        s = sec(at)
        e = min(len(out), s + len(x))
        out[s:e] += x[:e - s] * g
    return out
def unit(x): return x / max(np.abs(x).max(), 1e-9)
def swish(name, seconds, path, q, shape_):
    return unit(svf(noise(name, seconds), curve(seconds, *path), q) * curve(seconds, *shape_))

def jab(v):
    s, top = (.24, .2, .28)[v], (2600, 3300, 2100)[v]
    return mix(s, (swish(f'jab{v}', s, [(0, 500), (.55, top), (1, 900)], 2.2, [(0, 0), (.5, 1), (.7, .45), (1, 0)]), 0, 1))

def hit(v):
    body = one_of('muted' if v % 2 == 0 else 'muted2')[:, :sec(.3)]
    slap = shape(noise(f'hit{v}', .09) * np.exp(-np.arange(sec(.09)) / sec(.012)), low=(3500, 4500, 2800)[v], high=300)
    return env(mix(.34, (unit(mono(body)), 0, .8), (unit(slap), 0, .7), (thump((170, 150, 190)[v], 70, .2, .05), 0, .55)), .001, .08)

def smack(name, seconds, decay):
    """The part of a big impact that a phone speaker can play: a burst of noise in the middle."""
    return unit(shape(noise(name, seconds) * np.exp(-np.arange(sec(seconds)) / sec(decay)), low=2600, high=280))

def heavy(v):
    x = mix(1.3, (unit(mono(one_of('bd_hard')[:, :sec(1.3)])), 0, .8), (thump((120, 105, 135)[v], (38, 34, 42)[v], 1.1, .3, 3), 0, .5), (smack(f'heavys{v}', .5, .07), 0, .9),
            (clicks(f'heavy{v}', .6, 22 + 5 * v, .06, 300, 5500), .012, 1.), (clicks(f'heavyb{v}', .8, 30, .18, 300, 1800), .06, .5))
    return env(mono(room(np.vstack([x, x]), .5, .1, f'heavy{v}', False)), .001, .35)

def sweep(v):
    s = (1.0, 1.15)[v]
    low = swish(f'sweep{v}', s, [(0, 120), (.55, (750, 620)[v]), (1, 160)], 1.8, [(0, 0), (.55, 1), (.8, .4), (1, 0)])
    hiss = swish(f'sweeph{v}', s, [(0, 600), (.6, (2400, 1900)[v]), (1, 700)], 2.5, [(0, 0), (.3, .1), (.6, 1), (.75, .25), (1, 0)])
    weight = shape(noise(f'sweepw{v}', s), low=220, high=50) * curve(s, (0, 0), (.55, 1), (1, 0))
    return mix(s, (low, 0, .85), (hiss, 0, .35), (unit(weight), 0, .5))

def duck(v):
    s = (.38, .44)[v]
    r = rng(f'duck{v}')
    grain = np.interp(np.arange(sec(s)), np.arange(0, sec(s) + 300, 300), r.uniform(.15, 1, sec(s) // 300 + 2))
    cloth = shape(noise(f'duckc{v}', s), low=5200, high=900) * grain * curve(s, (0, 0), (.15, 1), (.45, .35), (.65, .8), (1, 0))
    air = swish(f'ducka{v}', s, [(0, 900), (.4, 350), (1, 250)], 1.3, [(0, 0), (.3, 1), (1, 0)])
    return env(mix(s, (unit(cloth), 0, .75), (air, 0, .6)), .006, .08)

def crack(v):
    wood = resample(one_of('wood'), (.55, .48, .65)[v])[:, :sec(.25)]
    snap = one_of('slap')[:, :sec(.2)]
    x = mix(.7, (unit(mono(wood)), 0, .6), (unit(mono(snap)), (.0, .035, .02)[v], .45), (clicks(f'crack{v}', .6, (26, 34, 20)[v], (.05, .09, .03)[v], 600, 7000), 0, .9),
            (clicks(f'crackb{v}', .6, 14, .15, 250, 1500), .03, .45), (thump(150, 60, .25, .06, 2), 0, .4))
    return env(x, .001, .15)

def fall():
    s = 2.8
    grind = shape(noise('grind', s), low=420, high=55)
    grain = np.interp(np.arange(sec(s)), np.arange(0, sec(s) + 2000, 2000), rng('grind-g').uniform(.2, 1, sec(s) // 2000 + 2))
    grind = unit(grind * grain) * curve(s, (0, .25), (.18, .8), (.45, 1), (.7, .5), (1, 0))
    bd = unit(mono(one_of('bd_hard')[:, :sec(1.6)]))
    x = mix(s, (grind, 0, .4), (clicks('fall0', .7, 24, .2, 500, 4000), 0, .3),
            (bd, .55, .7), (thump(110, 40, .8, .2, 3), .55, .35), (smack('fall-s1', .5, .08), .55, .5), (clicks('fall1', .8, 30, .09, 300, 4500), .57, .55),
            (bd, 1.3, 1.), (thump(100, 32, 1.4, .38, 3), 1.3, .5), (smack('fall-s2', .7, .12), 1.3, .8), (clicks('fall2', 1.4, 60, .2, 300, 4000), 1.32, 1.),
            (clicks('fall3', .9, 16, .3, 700, 5000), 1.85, .25))
    return env(mono(room(np.vstack([x, x]), 1.0, .16, 'fall', False)), .01, .7)

def one_bell():
    x = mono(resample(one_of('bell_d3'), .5))[:sec(3.0)]      # an octave down: a low bell
    return env(mono(room(np.vstack([x, x]), 1.6, .15, 'one', False, 4000)), .002, 1.4)

def page():
    s = .6
    r = rng('page')
    grain = np.interp(np.arange(sec(s)), np.arange(0, sec(s) + 160, 160), r.uniform(0, 1, sec(s) // 160 + 2) ** 2)
    x = shape(noise('paper', s), low=6000, high=1200) * (.35 + grain) * curve(s, (0, 0), (.18, .7), (.35, .25), (.6, 1), (1, 0))
    return env(unit(x), .01, .12)

def tap():
    x = resample(one_of('wood'), 1.35)[:, :sec(.07)]
    return env(mono(x), .0005, .04)

def ready():
    a = note('chime_A4', 81, .5, release=.2)
    d = note('chime_D5', 86, 1.0, release=.5)
    return env(mix(1.35, (a, 0, .8), (d, .24, 1.)), .002, .4)

# ---------------------------------------------------------------- writing and measuring
def wav_args(channels): return ['-f', 'f32le', '-ar', str(SR), '-ac', str(channels)]
def raw(x): return np.atleast_2d(x).T.astype(np.float32).tobytes()

def measure(source, data=None, channels=2):
    """ffmpeg ebur128: integrated LUFS, highest momentary LUFS and true peak in dBTP."""
    before = wav_args(channels) if data is not None else []
    # silence after, so that a very short sound still fills the 400 ms window
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *before, '-i', str(source), '-af', 'apad=pad_dur=0.5,ebur128=peak=true:framelog=info', '-f', 'null', '-'],
                         input=data, capture_output=True, check=True).stderr.decode()
    momentary = max(float(v) for v in re.findall(r' M:\s*(-?[\d.]+)', log))
    end = log[log.rindex('Summary:'):]
    integrated = float(re.search(r'I:\s*(-?[\d.]+) LUFS', end).group(1))
    peak = float(re.search(r'Peak:\s*(-?[\d.]+|-inf) dBFS', end).group(1))
    return integrated, momentary, peak

def level(x, target, which):
    channels = x.shape[0]
    got = measure('-', raw(x), channels)[which]
    return 10 ** ((target - got) / 20)

def encode(x, path, kbps):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *wav_args(x.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', str(path)], input=raw(x), check=True)

def padded(x): return np.concatenate([x[:, -PAD:], x, x[:, :PAD]], 1)

def join_report(files, seconds):
    """Decodes the loop and looks at the jump from loopEnd back to loopStart, also with both moved by 2000 samples."""
    start, end = PAD, PAD + sec(seconds)
    rows = []
    for f in files:
        x = decode(f)
        step, normal, miss = 0., 0., -200.
        for shift in (-2000, 0, 2000):
            s, e = start + shift, end + shift
            jump = np.abs(x[:, s] - x[:, e - 1]).max()
            near = np.abs(np.diff(x[:, s - sec(.05):s + sec(.05)])).max(0)
            near2 = np.abs(np.diff(x[:, e - sec(.05):e + sec(.05)])).max(0)
            big = max(np.percentile(near, 99.5), np.percentile(near2, 99.5), 1e-9)
            if jump / big >= step / max(normal, 1e-9): step, normal = jump, big
            m = min(sec(.3), x.shape[1] - e)
            diff = np.sqrt(np.mean((x[:, s:s + m] - x[:, e:e + m]) ** 2))
            miss = max(miss, 20 * np.log10(diff / np.sqrt(np.mean(x[:, s:s + m] ** 2)) + 1e-12))
        rows.append((f.name, step, normal, step / normal, miss))
    return rows

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.mp3'): old.unlink()
    sounds, table, joins = {}, [], []
    def url(name): return f'media/sound/{name}.mp3'
    def row(name, x_seconds, channels, kbps, note_=''):
        path = OUT / f'{name}.mp3'
        i, m, p = measure(path)
        short = x_seconds < 3 and channels == 1
        table.append((name, x_seconds, channels, kbps, path.stat().st_size, None if short else i, m, p, note_))
        if p > -1: raise SystemExit(f'{name}: true peak {p} dBTP is above -1')

    def loop(ident, stems, seconds, target, kbps):
        total = sum(stems)
        g = level(total, target, 0)
        curve_ = limit(total * g, CEIL, True) * g
        stems = [s * curve_ for s in stems]
        names = [ident] if len(stems) == 1 else [f'{ident}-{k + 1}' for k in range(len(stems))]
        for name, s in zip(names, stems):
            encode(padded(s), OUT / f'{name}.mp3', kbps)
            row(name, seconds + 2 * PAD / SR, 2, kbps, 'loop')
        files = [OUT / f'{n}.mp3' for n in names]
        joins.extend(join_report(files, seconds))
        entry = {'files': [url(n) for n in names], 'loop': {'start': PAD / SR, 'end': PAD / SR + seconds}, 'gain': 1}
        if len(stems) > 1:
            entry['layers'] = len(stems)
            for k in range(2, len(stems) + 1):
                mixed = sum(decode(f) for f in files[:k])
                i, m, p = measure('-', raw(mixed), 2)
                table.append((f'{ident} layers 1 to {k}, together', seconds + 2 * PAD / SR, 2, 0, 0, i, m, p, 'as mixed in the page'))
                if p > -1: raise SystemExit(f'{ident} layers 1 to {k}: true peak {p} dBTP is above -1')
        sounds[ident] = entry

    loop('home', [home()], HOME_S, -18, 96)
    loop('prologue', [prologue()], PROLOGUE_S, -24, 80)
    loop('slab', slab(), SLAB_S, -18, 96)

    for name, make, target in [('lift', lift, -16), ('gift', gift, -19)]:
        x = make()
        x = x * level(x, target, 0)
        x = x * limit(x, CEIL, False)
        encode(x, OUT / f'{name}.mp3', 96)
        row(name, x.shape[1] / SR, 2, 96)
        sounds[name] = {'files': [url(name)], 'gain': 1}

    # name, variations, loudest 400 ms in LUFS
    for name, count, target, make in [('jab', 3, -23, jab), ('hit', 3, -18, hit), ('heavy', 3, -13, heavy), ('sweep', 2, -19, sweep),
                                      ('duck', 2, -25, duck), ('crack', 3, -18, crack), ('fall', 1, -14, fall), ('one', 1, -17, one_bell),
                                      ('page', 1, -28, page), ('tap', 1, -28, tap), ('ready', 1, -19, ready)]:
        files = []
        for v in range(count):
            label = name if count == 1 else f'{name}-{v + 1}'
            x = np.atleast_2d(make(v) if count > 1 else make())
            x = shape(np.pad(x, ((0, 0), (0, 2048))), high=35)[:, :x.shape[1]]
            x = env(x, .0005, .01) * level(x, target, 1)
            x = x * limit(x, CEIL, False)
            path = OUT / f'{label}.mp3'
            for _ in range(5):
                encode(x, path, 64)
                over = measure(path)[2] - -1.3
                if over <= 0: break
                x = x * 10 ** (-(over + .2) / 20)
            row(label, x.shape[1] / SR, 1, 64)
            files.append(url(label))
        sounds[name] = {'files': files, 'gain': 1}

    total = sum(f.stat().st_size for f in OUT.glob('*.mp3'))
    if total > 2_500_000: raise SystemExit(f'{total} bytes is over 2.5 MB')
    lines = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sounds.items())
    (ROOT / 'content' / 'sounds.json').write_text('{\n' + lines + '\n}\n')

    md = ['| File | Seconds | Channels | kbps | Bytes | Integrated LUFS | Loudest 400 ms LUFS | True peak dBTP | Note |', '|---|---|---|---|---|---|---|---|---|']
    for name, s, ch, kbps, size, i, m, p, note_ in table:
        md.append(f"| {name} | {s:.2f} | {ch} | {kbps or ''} | {size or ''} | {'' if i is None else f'{i:.1f}'} | {m:.1f} | {p:.1f} | {note_} |")
    md += ['', f'Total of all files: {total} bytes ({total / 1e6:.2f} MB, limit 2.5 MB).', '',
           'Loop joins (decoded mp3, the worst of loop points moved by -2000, 0 and +2000 samples):', '',
           '| File | Step at the join | Normal step nearby (99.5th percentile) | Ratio | 300 ms after loopEnd against 300 ms after loopStart, difference in dB (lower is closer) |', '|---|---|---|---|---|']
    md += [f'| {n} | {a:.4f} | {b:.4f} | {c:.2f} | {d:.1f} |' for n, a, b, c, d in joins]
    readme = HERE / 'README.md'
    head = readme.read_text().split('<!-- measured -->')[0] if readme.exists() else ''
    readme.write_text(head + '<!-- measured -->\n' + '\n'.join(md) + '\n')
    print('\n'.join(md))

if __name__ == '__main__':
    main()
