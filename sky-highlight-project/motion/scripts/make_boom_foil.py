# Comic-pop rainbow prism holo foil with starbursts, lightning bolts and tiny footballs.
# Deterministic. Writes public/boom_foil.jpg (2048x2867, poster) and public/boom_foil_1024.jpg (video).
import math, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
W, H = 2048, 2867
rng = np.random.default_rng(2026)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
xn, yn = x / W, y / H

def noise(sigma, seed):
    r = np.random.default_rng(seed).standard_normal((H // 4, W // 4)).astype(np.float32)
    f = gaussian_filter(r, sigma / 4, mode='wrap')
    f = (f - f.mean()) / f.std()
    return np.array(Image.fromarray(f).resize((W, H), Image.BICUBIC))

# --- rainbow prism base: diagonal hue sweep + radial rays from a few burst centres
hue = (0.55 * (xn * 0.9 + yn * 1.1) + 0.07 * noise(220, 1) + 0.04 * np.sin(2 * np.pi * (xn * 3 - yn * 2))) % 1.0
centres = [(0.28, 0.22), (0.78, 0.38), (0.35, 0.62), (0.72, 0.82), (0.2, 0.9)]
ray = np.zeros((H, W), np.float32)
for i, (cx, cy) in enumerate(centres):
    ang = np.arctan2(y - cy * H, x - cx * W)
    d = np.hypot(x - cx * W, y - cy * H) / W
    ray += np.cos(ang * (14 + 2 * i) + i) * np.exp(-d * 2.2) * 0.5
sat = np.clip(0.62 + 0.18 * np.sin(2 * np.pi * (xn * 2 + yn * 3)), 0.45, 0.85)
val = np.clip(0.92 + 0.10 * ray + 0.05 * noise(60, 2), 0.6, 1.0)
# hsv -> rgb vectorised
h6 = hue * 6.0
i = np.floor(h6).astype(int) % 6
f = h6 - np.floor(h6)
p = val * (1 - sat); q = val * (1 - sat * f); t = val * (1 - sat * (1 - f))
rgb = np.zeros((H, W, 3), np.float32)
for k, (r_, g_, b_) in enumerate([(val, t, p), (q, val, p), (p, val, t), (p, q, val), (t, p, val), (val, p, q)]):
    m = i == k
    rgb[m, 0] = r_[m]; rgb[m, 1] = g_[m]; rgb[m, 2] = b_[m]
base = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).convert('RGBA')

# --- comic shapes on a transparent overlay
ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(ov)
PAL = [(255, 226, 64), (255, 120, 190), (80, 220, 255), (255, 150, 40), (170, 255, 90), (255, 255, 255), (190, 130, 255)]

def star(cx, cy, r, n, rot, inner=0.55, jitter=0.12):
    pts = []
    for k in range(2 * n):
        a = rot + math.pi * k / n
        rr = r * (1 if k % 2 == 0 else inner) * (1 + rng.uniform(-jitter, jitter))
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts

placed = []
def free(cx, cy, r, gap=0.55):
    return all(math.hypot(cx - px, cy - py) > (r + pr) * gap for px, py, pr in placed)

# big -> small packing
for r_lo, r_hi, count, tries in [(230, 330, 9, 400), (140, 220, 22, 500), (80, 130, 38, 700), (45, 75, 40, 900)]:
    n_done = 0
    for _ in range(tries):
        if n_done >= count:
            break
        r = rng.uniform(r_lo, r_hi)
        cx, cy = rng.uniform(-r * 0.3, W + r * 0.3), rng.uniform(-r * 0.3, H + r * 0.3)
        if not free(cx, cy, r):
            continue
        placed.append((cx, cy, r)); n_done += 1
        col = PAL[rng.integers(len(PAL))]
        pts = star(cx, cy, r, int(rng.integers(9, 17)), rng.uniform(0, 6.28))
        outline = (20, 20, 28, 255) if rng.random() < 0.65 else (255, 255, 255, 255)
        lw = max(4, int(r * 0.045))
        d.polygon(pts, fill=col + (int(rng.uniform(225, 255)),), outline=outline, width=lw)
        # inner burst for depth
        pts2 = star(cx, cy, r * 0.58, int(rng.integers(8, 13)), rng.uniform(0, 6.28), 0.6, 0.08)
        c2 = PAL[rng.integers(len(PAL))]
        d.polygon(pts2, fill=c2 + (235,), outline=(255, 255, 255, 230) if outline[0] < 100 else (20, 20, 28, 220), width=max(3, lw // 2))

def bolt(cx, cy, s, rot):
    base_pts = [(0, -1), (0.38, -0.12), (0.1, -0.12), (0.45, 1), (-0.42, 0.1), (-0.08, 0.1), (-0.34, -0.6)]
    c, sn = math.cos(rot), math.sin(rot)
    return [(cx + s * (px * c - py * sn), cy + s * (px * sn + py * c)) for px, py in base_pts]

for _ in range(46):
    s = rng.uniform(40, 95)
    cx, cy = rng.uniform(0, W), rng.uniform(0, H)
    d.polygon(bolt(cx, cy, s, rng.uniform(-0.6, 0.6)), fill=(255, 240, 60, 245), outline=(20, 20, 28, 255), width=max(3, int(s * 0.07)))

def football(cx, cy, r):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 255), outline=(20, 20, 28, 255), width=max(3, int(r * 0.1)))
    pr = r * 0.38
    pent = [(cx + pr * math.cos(-math.pi / 2 + k * 2 * math.pi / 5), cy + pr * math.sin(-math.pi / 2 + k * 2 * math.pi / 5)) for k in range(5)]
    d.polygon(pent, fill=(20, 20, 28, 255))
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        px, py = cx + pr * math.cos(a), cy + pr * math.sin(a)
        ex, ey = cx + r * 0.86 * math.cos(a), cy + r * 0.86 * math.sin(a)
        d.line((px, py, ex, ey), fill=(20, 20, 28, 255), width=max(2, int(r * 0.07)))

for _ in range(70):
    r = rng.uniform(26, 52)
    football(rng.uniform(0, W), rng.uniform(0, H), r)

img = Image.alpha_composite(base, ov).convert('RGB')
a = np.asarray(img).astype(np.float32) / 255
# diagonal prism sheen + fine sparkle
sheen = 0.5 + 0.5 * np.sin(2 * np.pi * (xn * 2.0 + yn * 1.3) + 0.8)
a = a * (0.92 + 0.14 * sheen[..., None])
sp = noise(2.5, 9)
a += (np.clip(sp - 2.3, 0, None) * 0.45)[..., None]
out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
out.save('public/boom_foil.jpg', quality=88)
out.resize((1024, 1434), Image.LANCZOS).save('public/boom_foil_1024.jpg', quality=88)
print('boom foil ok', len(placed), 'bursts')
