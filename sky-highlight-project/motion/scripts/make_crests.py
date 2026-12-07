# Circular, supersampled-mask crests -> public/crest_rangers.png, public/crest_coachjames.png
from PIL import Image, ImageDraw
root = '/home/user/genestjan/sky-highlight-project'
def circ(src, cx, cy, r, out, scale=1):
    im = Image.open(src).convert('RGB')
    pad = 3
    box = im.crop((cx - r - pad, cy - r - pad, cx + r + pad, cy + r + pad)).convert('RGBA')
    S = 4
    m = Image.new('L', (box.width * S, box.height * S), 0)
    ImageDraw.Draw(m).ellipse((pad * S, pad * S, (pad + 2 * r) * S, (pad + 2 * r) * S), fill=255)
    box.putalpha(m.resize(box.size, Image.LANCZOS))
    if scale != 1:
        box = box.resize((int(box.width * scale), int(box.height * scale)), Image.LANCZOS)
    box.save(out)
    print(out, box.size)
circ(f'{root}/raw/FB_IMG_1796645301343.jpg', 479, 399, 292, 'public/crest_rangers.png', 1.0)
circ(f'{root}/raw/coach_james_logo.jpg', 382, 387, 314, 'public/crest_coachjames.png', 1.0)
