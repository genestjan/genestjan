# portrait_ghost.png from raw/ via rembg (birefnet-general)
import os, numpy as np
from PIL import Image, ImageOps, ImageEnhance
os.environ['U2NET_HOME'] = '/home/user/genestjan/sky-highlight-project/models'
from rembg import new_session, remove
root = '/home/user/genestjan/sky-highlight-project'
# --- portrait
im = Image.open(f'{root}/raw/FB_IMG_1796645255127.jpg').convert('RGB')
crop = im.crop((690, 120, 1190, 720))
s = new_session('birefnet-general', providers=['CPUExecutionProvider'])
cut = remove(crop, session=s)
a = np.array(cut.split()[3]).astype(np.float32) / 255
g = ImageOps.autocontrast(cut.convert('RGB').convert('L'), cutoff=1)
g = ImageEnhance.Contrast(g).enhance(1.25)
gh, gw = a.shape
fade = np.ones(gh, np.float32)
f0 = int(gh * 0.62)
fade[f0:] = np.linspace(1, 0, gh - f0) ** 1.4
a = a * fade[:, None]
out = Image.merge('LA', (g, Image.fromarray((a * 255).astype(np.uint8))))
out = out.convert('RGBA').resize((gw * 2, gh * 2), Image.LANCZOS)
out.save('public/portrait_ghost.png')
print('portrait ok', out.size)  # crests: see make_crests.py
