"""Turns a render's light groups into one picture, the way the app will."""
import sys, numpy as np, OpenEXR
from PIL import Image
def load(p):
    parts = {q.name().split('.')[-1]: {k.split('.')[-1]: v.pixels.astype(np.float32) for k, v in q.channels.items()} for q in OpenEXR.File(p, separate_channels=True).parts}
    lum = lambda n: np.mean([parts['Combined_' + n][c] for c in 'RGB'], axis=0)
    return dict(fire=lum('fire'), heart=lum('heart'), key=lum('key'), alpha=parts['Combined']['A'], z=next((list(v.values())[0] for k, v in parts.items() if k in ('Depth', 'Z')), None))
def tone(x): x = np.maximum(x, 0); return np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1) ** (1 / 2.2)
def grade(L, sys_=(1, .035, .03), hot=(1, .22, .04), cool=(.36, .5, 1), f=1, h=1, k=1): return sum(L[n][..., None] * np.array(c) * g for n, c, g in (('fire', sys_, f), ('heart', hot, h), ('key', cool, k)))
if __name__ == '__main__':
    L = load(sys.argv[1]); print({k: (float(v[np.isfinite(v)].min()), float(np.percentile(v, 50)), float(np.percentile(v, 99))) for k, v in L.items() if v is not None})
    g = [float(x) for x in sys.argv[3:6]] or [1, 1, 1]; Image.fromarray((tone(grade(L, f=g[0], h=g[1], k=g[2])) * 255).astype(np.uint8)).save(sys.argv[2])
