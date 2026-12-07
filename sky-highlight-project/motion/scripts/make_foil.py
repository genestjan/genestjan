# Seamless pearl/silver holographic foil -> public/foil.jpg (1024px tile). Source at scripts/foil_2048.png
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
N = 2048
y, x = np.mgrid[0:N, 0:N] / N
def pnoise(sigma, seed):
    r = np.random.default_rng(seed).standard_normal((N, N))
    f = gaussian_filter(r, sigma, mode='wrap')
    return (f - f.mean()) / f.std()
warp = pnoise(60, 11) * 0.035 + pnoise(20, 12) * 0.012
# thin diagonal bands, integer frequencies keep the tile seamless
ph = 7 * x + 6 * y + 0.12 * warp * 10
ph2 = 9 * x - 4 * y + 0.37
band = np.sin(2 * np.pi * ph) * 0.8 + np.sin(2 * np.pi * ph2) * 0.2
# pastel rainbow from cosine palette
d = np.array([0.0, 0.33, 0.67])
rainbow = 0.5 + 0.5 * np.cos(2 * np.pi * (band[..., None] * 0.5 + d))
# soft diagonal light gradient + pearl base
light = 0.5 + 0.5 * np.sin(2 * np.pi * (1 * x + 1 * y) + 0.6)
base = 0.80 + 0.12 * light
base = base[..., None] * np.array([0.97, 0.985, 1.0])
sat = 0.40
col = base + sat * (rainbow - 0.5) * 0.9
# fine crinkle relief
fine = pnoise(2.4, 5) * 0.7 + pnoise(1.2, 6) * 0.3
gy, gx = np.gradient(gaussian_filter(fine, 1.0, mode='wrap'))
shade = np.clip(0.5 + (gx + gy) * 6, 0, 1)
col = col * (0.90 + 0.18 * shade[..., None])
# sparkle specks
sp = pnoise(0.7, 7)
col += (np.clip(sp - 2.4, 0, None) * 0.55)[..., None]
img = (np.clip(col, 0, 1) * 255).astype(np.uint8)
Image.fromarray(img).save('scripts/foil_2048.png', optimize=True)
Image.fromarray(img).resize((1024, 1024), Image.LANCZOS).save('public/foil.jpg', quality=90)
print('foil ok')
