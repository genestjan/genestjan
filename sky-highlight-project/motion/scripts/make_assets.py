# portrait_ghost.png (B&W, high contrast), headshot_color.png, headshot_circle.png from raw/ via rembg (birefnet-general)
import os
os.environ['U2NET_HOME'] = '/home/user/genestjan/sky-highlight-project/models'
os.environ.setdefault('OMP_NUM_THREADS', '2')
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageOps
from rembg import new_session, remove
root = '/home/user/genestjan/sky-highlight-project'
im = Image.open(f'{root}/raw/refs/5.jpg').convert('RGB')
crop = im.crop((380, 620, 780, 1020))  # face only, above the hands
cut = remove(crop, session=new_session('birefnet-general', providers=['CPUExecutionProvider']))
cut = cut.resize((cut.width * 2, cut.height * 2), Image.LANCZOS)
# colour headshot (gentle lift, no sharpening)
rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(cut.convert('RGB')).enhance(1.06)).enhance(1.05)
col = rgb.copy(); col.putalpha(cut.split()[3])
col.save('public/headshot_color.png')
# circle version over a soft sky gradient, face-centred
S = 900
cx, cy, r = 400, 390, 385  # 2x crop coords, face-centred with headroom
box = (cx - r, cy - r, cx + r, cy + r)
face = col.crop(box).resize((S, S), Image.LANCZOS)
bg = Image.new('RGB', (S, S))
px = np.zeros((S, S, 3), np.float32)
t = np.linspace(0, 1, S)[:, None]
px[...] = (np.array([150, 214, 255]) * (1 - t) + np.array([232, 246, 255]) * t)[:, None, :].reshape(S, 1, 3)
bg = Image.fromarray(px.astype(np.uint8)).convert('RGBA')
bg.alpha_composite(face)
M = 4
m = Image.new('L', (S * M, S * M), 0)
ImageDraw.Draw(m).ellipse((0, 0, S * M - 1, S * M - 1), fill=255)
bg.putalpha(m.resize((S, S), Image.LANCZOS))
bg.save('public/headshot_circle.png')
# B&W ghost: stronger contrast, bottom feather
a = np.array(cut.split()[3]).astype(np.float32) / 255
g = ImageOps.autocontrast(cut.convert('L'), cutoff=2)
g = ImageEnhance.Contrast(g).enhance(1.45)
gh, gw = a.shape
fade = np.ones(gh, np.float32)
f0 = int(gh * 0.66)
fade[f0:] = np.linspace(1, 0, gh - f0) ** 1.3
out = Image.merge('LA', (g, Image.fromarray((a * fade[:, None] * 255).astype(np.uint8)))).convert('RGBA')
out.save('public/portrait_ghost.png')
print('ok', col.size, bg.size, out.size)
