# Seamless iridescent holographic foil texture -> public/foil.png (2048x2048)
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
N = 2048
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N] / N
def pnoise(sigma, seed):
    r = np.random.default_rng(seed).standard_normal((N, N))
    f = gaussian_filter(r, sigma, mode='wrap')
    return (f - f.mean()) / f.std()
crinkle = pnoise(22, 1) * 0.7 + pnoise(9, 2) * 0.3
# periodic diagonal holographic flow (integer frequencies keep it seamless)
t = (np.sin(2*np.pi*(1*x + 2*y)) * 0.5 + np.sin(2*np.pi*(2*x - 1*y) + 1.3) * 0.35
     + np.sin(2*np.pi*(3*x + 1*y) + 0.4) * 0.15 + 0.10 * crinkle)
t = t * 0.9
# pastel cosine palette: cyan / lavender / pink / silver-gold
a = np.array([0.66, 0.70, 0.84]); b = np.array([0.26, 0.24, 0.16]); c = np.array([1.0, 1.0, 1.0]); d = np.array([0.0, 0.33, 0.67])
col = a + b * np.cos(2*np.pi*(c * t[..., None] + d))
# silver wash toward white
silver = np.array([0.93, 0.94, 0.97])
col = col * 0.82 + silver * 0.18
# crinkle relief shading
fine = pnoise(3.2, 5) * 0.7 + pnoise(1.6, 6) * 0.3
gy, gx = np.gradient(gaussian_filter(fine, 1.2, mode='wrap'))
shade = np.clip(0.5 + (gx + gy) * 5, 0, 1)
col = col * (0.92 + 0.14 * shade[..., None])
# fine sparkle
sp = pnoise(0.8, 3)
col += (np.clip(sp - 2.6, 0, None) * 0.5)[..., None]
img = (np.clip(col, 0, 1) * 255).astype(np.uint8)
Image.fromarray(img).save('scripts/foil_2048.png', optimize=True)
Image.open('scripts/foil_2048.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save('public/foil.jpg', quality=88)
print('foil ok')
