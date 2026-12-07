"""Relight the hero cut-out (classic image processing only, no generative AI).
Usage: python src/relight_hero.py [src] [dst]   (run from sky-highlight-project/)
Source defaults to the untouched backup work/upscale/hero_rgba_2x.orig.png.
Skin: Lab transfer (L set by a controlled lift, chroma matched to the poster reference, hue kept
from the footage). Hair/kit: near-neutral darks protected (charcoal/black, no grey). Face/hair
are despeckled + denoised, with no CLAHE and no sharpening."""
import json, os, sys
os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2, numpy as np
cv2.setNumThreads(2)

SRC = sys.argv[1] if len(sys.argv) > 1 else "work/upscale/hero_rgba_2x.orig.png"
DST = sys.argv[2] if len(sys.argv) > 2 else "work/relight/hero_rgba_2x_relit.png"
# reference skin from the poster photo (raw/FB_IMG_1796645255127.jpg), median Lab over forehead+cheeks
REF_LAB = (44.6, 10.0, -7.5)
P = dict(exposure=0.6, toe_k=0.006, skin_L=43.0, skin_L_spread=0.9, skin_chroma=12.5,
         dark_cap=22.0, dark_gain=2.3, clahe_clip=1.4, clahe_mix=0.35, usm_sigma=1.5, usm_amt=0.25,
         usm_thr=3, head_rx=0.125, head_ry=0.15)

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def to_lin(c): c = c / 255.0; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def to_srgb(l): l = np.clip(l, 0, 1); return np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055) * 255.0
def lab_of(bgr_u8): return cv2.cvtColor(bgr_u8.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
def bgr_of(lab): return np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2BGR), 0, 1) * 255

def main():
    im = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
    H, W = im.shape[:2]
    bgr = im[..., :3]; alpha = im[..., 3].astype(np.float32) / 255
    a_in = alpha > 0.5
    m = (alpha > 0.9).astype(np.float32)
    num = cv2.GaussianBlur(bgr.astype(np.float32) * m[..., None], (0, 0), 12)
    den = cv2.GaussianBlur(m, (0, 0), 12)[..., None] + 1e-4
    src = np.where(m[..., None] > 0, bgr.astype(np.float32), num / den).astype(np.uint8)

    meta = json.load(open("work/upscale/hero_2x_meta.json")); bb = json.load(open("work/hero/bbox.json"))
    ox, oy = meta["crop_origin"]; hx, hy = (bb["head_centre"][0] - ox) * 2, (bb["head_centre"][1] - oy) * 2
    ys, xs = np.where(a_in); subj_h = ys.max() - ys.min() + 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rx, ry = P["head_rx"] * subj_h, P["head_ry"] * subj_h
    d = np.sqrt(((xx - hx) / rx) ** 2 + ((yy - (hy + 0.1 * ry)) / ry) ** 2)
    head = cv2.GaussianBlur(1 - smoothstep(0.8, 1.2, d), (0, 0), 12)      # face + hair + neck

    # 1. despeckle + denoise face/hair BEFORE any lift (close removes small dark dots)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    closed = cv2.morphologyEx(src, cv2.MORPH_CLOSE, k)
    closed = cv2.medianBlur(closed, 5)
    y0, y1, x0, x1 = [int(v) for v in (max(hy - 1.3 * ry, 0), min(hy + 1.5 * ry, H), max(hx - 1.3 * rx, 0), min(hx + 1.3 * rx, W))]
    den_c = closed.copy()
    den_c[y0:y1, x0:x1] = cv2.fastNlMeansDenoisingColored(closed[y0:y1, x0:x1], None, 6, 6, 5, 15)
    src_d = (src.astype(np.float32) * (1 - head[..., None]) + den_c.astype(np.float32) * head[..., None]).astype(np.uint8)

    # 2. linear-light exposure + gentle filmic toe (neutral darks are re-handled in step 4)
    lin = to_lin(src_d[..., ::-1].astype(np.float32))
    Y = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    bx, by, br = (bb["ball_centre"][0] - ox) * 2, (bb["ball_centre"][1] - oy) * 2, bb["ball_radius"] * 2
    ball = 1 - smoothstep(0.95, 1.15, np.sqrt((xx - bx) ** 2 + (yy - by) ** 2) / br)
    g = 2.0 ** (P["exposure"] * (1 - 0.85 * ball)); lin = lin * g[..., None]; Y = Y * g   # ball is already bright: barely lift it
    kk = P["toe_k"]
    Yo = Y * (1 + kk) / (Y + kk)
    Yo = np.where(Yo > 0.8, 0.8 + 0.2 * (1 - np.exp(-(Yo - 0.8) / 0.2)), Yo)
    lin = lin * np.minimum(Yo / np.maximum(Y, 1e-5), 6.0)[..., None]
    out = 255.0 * (to_srgb(lin) / 255.0) ** 1.15
    lifted = np.clip(out[..., ::-1], 0, 255).astype(np.uint8)

    # 3. body-only local contrast (CLAHE on L, gentle)
    lab8 = cv2.cvtColor(lifted, cv2.COLOR_BGR2LAB)
    cl = cv2.createCLAHE(clipLimit=P["clahe_clip"], tileGridSize=(8, 8))
    L2 = cl.apply(lab8[..., 0]).astype(np.float32)
    mix = P["clahe_mix"] * (1 - head)
    lab8[..., 0] = np.clip(lab8[..., 0] * (1 - mix) + L2 * mix, 0, 255).astype(np.uint8)
    lifted = cv2.cvtColor(lab8, cv2.COLOR_LAB2BGR)

    # 4. Lab work on lifted image (float Lab, L 0..100)
    lab = lab_of(lifted); lab_o = lab_of(src_d)                  # lab_o = original (denoised) reference for darks
    L, A_, B_ = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.hypot(A_, B_); hue = np.degrees(np.arctan2(B_, A_))
    skin = ((hue > 8) & (hue < 70) & (chroma > 7) & (L > 12)).astype(np.float32) * a_in
    skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    skin = np.clip(cv2.GaussianBlur(skin, (0, 0), 3), 0, 1)
    sk = skin > 0.6
    medL, medC = float(np.median(L[sk])), float(np.median(chroma[sk]))
    # controlled lift: L -> target median (spread a little compressed), chroma -> reference chroma, hue kept
    Ls = P["skin_L"] + (L - medL) * P["skin_L_spread"] * (P["skin_L"] / medL)
    Ls = np.clip(Ls, 5, P["skin_L"] + 22)
    cs = P["skin_chroma"] / medC
    L = L * (1 - skin) + Ls * skin
    A_ = A_ * (1 + (cs - 1) * skin); B_ = B_ * (1 + (cs - 1) * skin)
    # protected near-neutral darks (hair, black kit): charcoal/black, no grey/blue cast
    Lo, co = lab_o[..., 0], np.hypot(lab_o[..., 1], lab_o[..., 2])
    w = (1 - smoothstep(7, 14, co)) * (1 - smoothstep(20, 34, Lo)) * (1 - skin)
    w = cv2.GaussianBlur(w, (0, 0), 1.5)
    Ld = np.minimum(Lo * P["dark_gain"] + 4, P["dark_cap"] + 0.15 * np.maximum(Lo - 15, 0))
    L = L * (1 - w) + Ld * w
    A_ = A_ * (1 - 0.65 * w); B_ = B_ * (1 - 0.65 * w)
    # tiny warm bias on the charcoal so it is not blue
    B_ = B_ + 0.6 * w
    lab = np.dstack([L, A_, B_]).astype(np.float32)
    f = bgr_of(lab)
    # neon green: keep vivid, small saturation nudge only
    hsv = cv2.cvtColor(f.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    h = hsv[..., 0]; green = smoothstep(25, 35, h) * (1 - smoothstep(50, 62, h))
    hsv[..., 1] = np.clip(hsv[..., 1] * (1 + 0.08 * green), 0, 255)
    f = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
    # 5. very light thresholded unsharp, body only
    gy = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    dtl = gy - cv2.GaussianBlur(gy, (0, 0), P["usm_sigma"])
    dtl = np.clip(np.sign(dtl) * np.maximum(np.abs(dtl) - P["usm_thr"], 0), -14, 14)
    f = np.clip(f + (P["usm_amt"] * dtl * (1 - head))[..., None], 0, 255)
    res = np.dstack([f.astype(np.uint8), im[..., 3]])
    res[..., :3][alpha == 0] = 0
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    cv2.imwrite(DST, res)

    # numbers
    def stats(x, name):
        lb = lab_of(x[..., :3]); c = np.hypot(lb[..., 1], lb[..., 2]); hh = np.degrees(np.arctan2(lb[..., 2], lb[..., 1]))
        s = sk & (hh > 8) & (hh < 70)
        face = s & (head > 0.6)
        print(f"{name}: skin(all) L={np.median(lb[..., 0][sk]):.1f} a={np.median(lb[..., 1][sk]):.1f} b={np.median(lb[..., 2][sk]):.1f} "
              f"chroma={np.median(c[sk]):.1f} hue={np.median(hh[sk]):.0f}; face-skin L={np.median(lb[..., 0][face]):.1f}")
        hair = a_in & (head > 0.6) & (~sk) & (lb[..., 0] < 35) & (c < 10)
        kit = a_in & (head < 0.05) & (~sk) & (lb[..., 0] < 35) & (c < 10)
        print(f"   hair L median={np.median(lb[..., 0][hair]):.1f} p90={np.percentile(lb[..., 0][hair], 90):.1f}; dark kit L median={np.median(lb[..., 0][kit]):.1f}; figure mean L={lb[..., 0][a_in].mean():.1f}")
    print("reference (poster) skin Lab:", REF_LAB, "chroma", round(float(np.hypot(*REF_LAB[1:])), 1), "hue", round(float(np.degrees(np.arctan2(REF_LAB[2], REF_LAB[1])))))
    stats(im, "before"); stats(res, "after ")

    def comp(x):
        al = x[..., 3:] / 255.; return (x[..., :3] * al + 128 * (1 - al)).astype(np.uint8)
    b, r = comp(im), comp(res)
    sm = lambda x: cv2.resize(x, None, fx=.35, fy=.35, interpolation=cv2.INTER_AREA)
    cv2.imwrite("work/relight/qa_full.png", np.hstack([sm(b), sm(r)]))
    cx, cy = int(hx), int(hy + 40); ya, xa = max(cy - 250, 0), max(cx - 250, 0)
    ref = cv2.imread("raw/FB_IMG_1796645255127.jpg")[230:520, 790:1060]
    ref = cv2.resize(ref, (int(ref.shape[1] * 500 / ref.shape[0]), 500), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite("work/relight/qa_face.png", np.hstack([ref, b[ya:ya + 500, xa:xa + 500], r[ya:ya + 500, xa:xa + 500]]))

if __name__ == "__main__":
    main()
