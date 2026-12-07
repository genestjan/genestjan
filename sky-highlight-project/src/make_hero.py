#!/usr/bin/env python
"""Hero cutout (boy + ball) and clean plate.
Usage: U2NET_HOME=models python src/make_hero.py [--frame work/frames/v342_n112.png] [--out work/hero]
Steps: birefnet on padded crop -> ball check/fix -> union -> largest comps ->
trimap -> pymatting alpha (LKM/CF) -> foreground decontamination -> RGBA, mask, bbox.json,
inpainted plate.
"""
import os, sys, json, time, argparse
os.environ.setdefault('U2NET_HOME', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models'))
os.environ.setdefault('OMP_NUM_THREADS', '2'); os.environ.setdefault('NUMBA_NUM_THREADS', '2')
import cv2, numpy as np, onnxruntime as ort
from PIL import Image
from rembg import new_session, remove
from pymatting import estimate_alpha_cf, estimate_alpha_lkm, estimate_foreground_ml

ap = argparse.ArgumentParser()
ap.add_argument('--frame', default='work/frames/v342_n112.png')
ap.add_argument('--out', default='work/hero')
ap.add_argument('--in', dest='inn', type=int, default=8, help='fg erosion px')
ap.add_argument('--out_px', type=int, default=5, help='unknown dilation px')
ap.add_argument('--lo', type=float, default=0.12, help='alpha floor remap')
ap.add_argument('--matting', default='cf', choices=['cf', 'lkm'])
ap.add_argument('--crop', default='0.32,0.88,0.32,0.68', help='x0,x1,y0,y1 fractions (padded region)')
ap.add_argument('--ball', default='0.43,0.53,0.57,0.65', help='x0,x1,y0,y1 fractions search region for ball')
a = ap.parse_args(); IN, OUT = a.inn, a.out_px
os.makedirs(a.out, exist_ok=True)
T = time.time()
def log(*s): print(f'[{time.time()-T:6.1f}s]', *s, flush=True)

im = cv2.imread(a.frame); H, W = im.shape[:2]
fx0, fx1, fy0, fy1 = map(float, a.crop.split(','))
x0, x1, y0, y1 = int(fx0*W), int(fx1*W), int(fy0*H), int(fy1*H)
crop = im[y0:y1, x0:x1]; ch, cw = crop.shape[:2]
so = ort.SessionOptions(); so.intra_op_num_threads = 2; so.inter_op_num_threads = 1
sess = new_session('birefnet-general', providers=['CPUExecutionProvider'], sess_options=so)
def seg(bgr):
    return np.array(remove(Image.fromarray(bgr[:, :, ::-1]), session=sess, only_mask=True))
cache = os.path.join(a.out, '_birefnet_crop.png')
if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(a.frame) and cv2.imread(cache, 0).shape == (ch, cw):
    m = cv2.imread(cache, 0); log('birefnet (cached)')
else:
    m = seg(crop); cv2.imwrite(cache, m); log('birefnet done')
hard = (m > 127).astype(np.uint8)

# --- ball: Hough circle in search region, check coverage, else add with tight-crop segmentation
bx0, bx1, by0, by1 = int(float(a.ball.split(',')[0])*W), int(float(a.ball.split(',')[1])*W), int(float(a.ball.split(',')[2])*H), int(float(a.ball.split(',')[3])*H)
reg = im[by0:by1, bx0:bx1]
g = cv2.medianBlur(cv2.cvtColor(reg, cv2.COLOR_BGR2GRAY), 7)
circ = cv2.HoughCircles(g, cv2.HOUGH_GRADIENT, dp=1.5, minDist=200, param1=120, param2=40, minRadius=60, maxRadius=160)
ball_c = None
if circ is not None:
    cx, cy, r = circ[0][0]; ball_c = (cx+bx0, cy+by0, r); log('hough ball', ball_c)
# tight segmentation of ball
if ball_c:
    cx, cy, r = ball_c; p = int(r*0.6)
    tx0, ty0, tx1, ty1 = int(cx-r-p), int(cy-r-p), int(cx+r+p), int(cy+r+p)
    bm = seg(im[ty0:ty1, tx0:tx1]) > 127
    full = np.zeros((H, W), np.uint8); full[ty0:ty1, tx0:tx1] = bm
    yy, xx = np.mgrid[:H, :W]
    disc = ((xx-cx)**2 + (yy-cy)**2) <= (r*1.15)**2
    ballm = (full.astype(bool) & disc)
    cov = (hard[:, :].astype(bool)[...] if False else None)
    ball_full = np.zeros((H, W), bool); ball_full[y0:y1, x0:x1] = hard.astype(bool)
    inb = ball_full[disc].mean()
    log(f'birefnet coverage of ball disc: {inb:.2f}; tight seg coverage {ballm[disc].mean():.2f}')
    if inb < 0.9:   # ball missing/partial: add tight mask, else fall back to circle
        add = ballm if ballm.sum() > 0.6*disc.sum()*0.8 else ((xx-cx)**2+(yy-cy)**2 <= (r*0.97)**2)
        ball_full |= add; log('ball added')
    hard = ball_full[y0:y1, x0:x1].astype(np.uint8)

# --- clean: close tiny holes, keep largest comps (boy + ball)
hard = cv2.morphologyEx(hard, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
n, lab, st, cen = cv2.connectedComponentsWithStats(hard, 8)
areas = st[1:, cv2.CC_STAT_AREA]; order = np.argsort(-areas)+1
keep = [order[0]] + [k for k in order[1:] if st[k, cv2.CC_STAT_AREA] > 0.02*areas.max()]
if ball_c and True:  # ensure ball component kept
    bl = lab[int(ball_c[1]-y0), int(ball_c[0]-x0)]
    if bl and bl not in keep: keep.append(bl)
hard = np.isin(lab, keep).astype(np.uint8)
if not ball_c:  # fall back: ball = kept component whose centroid is in the ball search region
    for kk in keep:
        gx, gy = cen[kk][0]+x0, cen[kk][1]+y0
        if bx0 <= gx <= bx1 and by0 <= gy <= by1:
            ball_c = (gx, gy, float(np.sqrt(st[kk, cv2.CC_STAT_AREA]/np.pi))); log('ball from component', ball_c)
# fill interior holes
ff = hard.copy(); cv2.floodFill(ff, np.zeros((ch+2, cw+2), np.uint8), (0, 0), 2)
hard[ff == 0] = 1
log('components kept', len(keep), 'of', n-1)

# --- trimap + matting
k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1))
fg = cv2.erode(hard, k(IN)); unk = cv2.dilate(hard, k(OUT))
tri = np.where(fg > 0, 1.0, np.where(unk > 0, 0.5, 0.0))
img = crop[:, :, ::-1].astype(np.float64)/255
mfn = estimate_alpha_cf if a.matting == 'cf' else estimate_alpha_lkm
alpha = mfn(img, tri); alpha = np.clip(alpha, 0, 1)
alpha[tri == 1] = 1; alpha[tri == 0] = 0
alpha = np.clip((alpha-a.lo)/(0.92-a.lo), 0, 1)   # kill faint dirt haze, keep soft ramp
log('matting', a.matting)
# ball: the matte picks up dirt/contact shadow around it; use a feathered fitted ellipse instead
if ball_c:
    lb = lab[int(ball_c[1]-y0), int(ball_c[0]-x0)]
    if lb:
        cm = (lab == lb).astype(np.uint8)
        cnts, _ = cv2.findContours(cm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        (ecx, ecy), (ea, eb), ang = cv2.fitEllipse(max(cnts, key=cv2.contourArea))
        em = np.zeros((ch, cw), np.uint8)
        cv2.ellipse(em, ((ecx, ecy), (ea*0.94, eb*0.94), ang), 255, -1, cv2.LINE_AA)
        ea_ = cv2.GaussianBlur(em.astype(np.float64)/255, (0, 0), 1.6)
        zone = cv2.dilate(cm, k(14)) > 0
        alpha = np.where(zone, ea_, alpha)
        log('ball ellipse', ecx+x0, ecy+y0, ea, eb)
F = estimate_foreground_ml(img, alpha)
log('foreground estimated')
# decontaminate: where alpha<1 the FG estimate is used; edge colours now from FG estimate
# edge colours: replace low-alpha colours by a smooth inward-propagated core colour (no dirt fringe)
from scipy import ndimage as ndi
core = alpha > 0.9
wgt = core.astype(np.float64)[..., None]
sm = cv2.GaussianBlur(F*wgt, (0, 0), 3) / np.maximum(cv2.GaussianBlur(wgt[..., 0], (0, 0), 3)[..., None], 1e-4)
_, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
near = sm[iy, ix]
w = np.clip((alpha-0.5)/0.45, 0, 1)[..., None]          # trust FG estimate only where fairly opaque
F = np.where(core[..., None], F, w*F + (1-w)*near)
Fu = np.clip(F*255, 0, 255).astype(np.uint8)
rgba_c = np.dstack([Fu, (alpha*255+.5).astype(np.uint8)])
rgba = np.zeros((H, W, 4), np.uint8); rgba[y0:y1, x0:x1] = rgba_c
rgba[rgba[..., 3] == 0, :3] = 0
Image.fromarray(rgba, 'RGBA').save(os.path.join(a.out, 'hero_rgba.png'))
A = rgba[..., 3]; cv2.imwrite(os.path.join(a.out, 'hero_mask.png'), A)

# --- bbox.json
ys, xs = np.where(A > 8)
fullhard = np.zeros((H, W), np.uint8); fullhard[y0:y1, x0:x1] = hard
n2, lab2, st2, cen2 = cv2.connectedComponentsWithStats(fullhard, 8)
info = {'canvas': [W, H], 'bbox_xyxy': [int(xs.min()), int(ys.min()), int(xs.max()+1), int(ys.max()+1)]}
if ball_c: info['ball_centre'] = [round(float(ball_c[0]), 1), round(float(ball_c[1]), 1)]; info['ball_radius'] = round(float(ball_c[2]), 1)
# head centre: topmost region of the boy's component; take centroid of the mask in the top 9% of the boy (excluding arms via narrow band)
bl = lab2[int(ball_c[1]), int(ball_c[0])] if ball_c else 0
boy = np.isin(lab2, [i for i in range(1, n2) if i != bl]) & (fullhard > 0)
by, bxs = np.where(boy); top = by.min(); hh = by.max()-top
band = boy[top:top+int(.02*hh)]; ry, rx = np.where(band); crown_x = int(rx.mean())
win = boy[top:top+int(.17*hh)].copy(); win[:, :max(crown_x-120, 0)] = 0; win[:, crown_x+120:] = 0
ry, rx = np.where(win)
info['head_top'] = [crown_x, int(top)]
info['head_centre'] = [int(rx.mean()), int(top+ry.mean())]
info['head_note'] = 'estimated: centroid of mask in the top 17% of the boy within +-120px of the crown; verify visually'
json.dump(info, open(os.path.join(a.out, 'bbox.json'), 'w'), indent=1)
log('saved', info)

# --- clean plate: mask dilated 25px (+margin); hole filled with a mirrored copy of the scene to the
# left of the hole (real ground/track texture, no smear), Poisson-blended; TELEA used as the seam-safe fallback.
hm = (A > 4).astype(np.uint8)*255
hm = cv2.dilate(hm, k(25))
hm2 = cv2.dilate(hm, k(20))
telea = cv2.inpaint(im, hm, 15, cv2.INPAINT_TELEA)        # spec pass
ys_, xs_ = np.where(hm2 > 0); xl, xr, yt, yb = xs_.min(), xs_.max(), ys_.min(), ys_.max()
xi = np.arange(W); xm = 2*xl - xi
xm = np.abs(xm); xm = np.where(xm >= W, 2*(W-1)-xm, xm).clip(0, W-1)    # mirror about hole's left edge (reflect at borders)
mir = im[:, xm]
# keep the mirrored source free of the subject: where the mirror lands on the hole itself use TELEA instead
src = np.where(hm2[:, xm][..., None] > 0, telea, mir)
pad = 40; y0p, y1p, x0p, x1p = max(yt-pad, 0), min(yb+pad, H), max(xl-pad, 0), min(xr+pad, W)
sub_src = np.ascontiguousarray(src[y0p:y1p, x0p:x1p]); sub_dst = np.ascontiguousarray(im[y0p:y1p, x0p:x1p])
sub_m = np.ascontiguousarray(hm2[y0p:y1p, x0p:x1p]); sub_m[:3] = sub_m[-3:] = 0; sub_m[:, :3] = sub_m[:, -3:] = 0
cen_ = (sub_dst.shape[1]//2, sub_dst.shape[0]//2)
# seamlessClone centres the mask bbox; compute bbox centre of the mask
yy, xx = np.where(sub_m > 0); cen_ = (int((xx.min()+xx.max())//2), int((yy.min()+yy.max())//2))
blend = cv2.seamlessClone(sub_src, sub_dst, sub_m, cen_, cv2.NORMAL_CLONE)
plate = im.copy(); plate[y0p:y1p, x0p:x1p] = blend
cv2.imwrite(os.path.join(a.out, 'plate_clean.png'), plate)
log('plate done')
