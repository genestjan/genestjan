"""Relight the hero cut-out (classic image processing only, no generative AI).
Usage: python src/relight_hero.py [src] [dst]   (run from sky-highlight-project/)"""
import json, os, sys
os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2, numpy as np
cv2.setNumThreads(2)

SRC = sys.argv[1] if len(sys.argv) > 1 else "work/upscale/hero_rgba_2x.png"
DST = sys.argv[2] if len(sys.argv) > 2 else "work/relight/hero_rgba_2x_relit.png"
P = dict(exposure=0.6, toe_k=0.006, face_stop=0.15, clahe_clip=1.6, clahe_tile=8, clahe_mix=0.6,
         warm=(1.0, 0.99, 0.97), sat=1.0, usm_sigma=1.5, usm_amt=0.45, usm_thr=3,
         face_rx=0.105, face_ry=0.13)

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def to_lin(c): c = c / 255.0; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def to_srgb(l): l = np.clip(l, 0, 1); return np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055) * 255.0

def main():
    im = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
    H, W = im.shape[:2]
    bgr = im[..., :3]; alpha = im[..., 3].astype(np.float32) / 255
    a_in = alpha > 0.5
    # bleed colour outward so blurs / CLAHE don't pull in the transparent-black matte
    m = (alpha > 0.9).astype(np.float32)
    num = cv2.GaussianBlur(bgr.astype(np.float32) * m[..., None], (0, 0), 12)
    den = cv2.GaussianBlur(m, (0, 0), 12)[..., None] + 1e-4
    src = np.where(m[..., None] > 0, bgr.astype(np.float32), num / den)

    meta = json.load(open("work/upscale/hero_2x_meta.json")); bb = json.load(open("work/hero/bbox.json"))
    ox, oy = meta["crop_origin"]; hx, hy = (bb["head_centre"][0] - ox) * 2, (bb["head_centre"][1] - oy) * 2
    ys, xs = np.where(a_in); subj_h = ys.max() - ys.min() + 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rx, ry = P["face_rx"] * subj_h, P["face_ry"] * subj_h
    d = np.sqrt(((xx - hx) / rx) ** 2 + ((yy - (hy + 0.15 * ry)) / ry) ** 2)
    face = cv2.GaussianBlur(1 - smoothstep(0.7, 1.25, d), (0, 0), 14)

    lin = to_lin(src[..., ::-1].astype(np.float32))            # RGB linear
    Y = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # exposure (+ extra on face)
    gain = 2.0 ** (P["exposure"] + P["face_stop"] * face)
    lin = lin * gain[..., None]; Y = Y * gain
    # filmic toe lift + soft shoulder on luminance, applied as a ratio (keeps hue)
    k = P["toe_k"]
    Yo = Y * (1 + k) / (Y + k)                                   # strong lift in shadows, ~identity near 1
    Yo = np.where(Yo > 0.8, 0.8 + 0.2 * (1 - np.exp(-(Yo - 0.8) / 0.2)), Yo)  # shoulder, no clipping
    ratio = Yo / np.maximum(Y, 1e-5)
    ratio = np.minimum(ratio, 6.0)
    lin = lin * ratio[..., None]
    out = to_srgb(lin)                                           # RGB 0..255
    out = 255.0 * (out / 255.0) ** 1.15                          # mild S: keep blacks/hair charcoal, not grey
    # skin warmth only where skin-ish (soft), plus tiny global warm
    ycc = cv2.cvtColor(np.clip(out[..., ::-1], 0, 255).astype(np.uint8), cv2.COLOR_BGR2YCrCb)
    skin = ((ycc[..., 1] > 133) & (ycc[..., 1] < 175) & (ycc[..., 2] > 85) & (ycc[..., 2] < 130)).astype(np.float32)
    skin = cv2.GaussianBlur(skin, (0, 0), 4)
    wr = 1 + (P["warm"][0] - 1) * (0.4 + 0.6 * skin); wb = 1 + (P["warm"][2] - 1) * (0.4 + 0.6 * skin)
    out[..., 0] *= wr; out[..., 2] *= wb
    # neutralise the blue cast the dusk shadows pick up (non-skin darks -> neutral-warm charcoal)
    yl = out @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    dk = (1 - smoothstep(60, 130, yl)) * (1 - skin)
    dk = dk[..., None] * 0.6
    tgt = np.stack([yl * 1.02, yl, yl * 0.97], -1)
    out = out * (1 - dk) + tgt * dk
    bgr_o = np.clip(out[..., ::-1], 0, 255).astype(np.uint8)
    # saturation (HSV; keeps neon vivid, shadows regain chroma after lift)
    hsv = cv2.cvtColor(bgr_o, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[..., 1] = np.clip(hsv[..., 1] * (P["sat"] + 0.15 * skin), 0, 255)
    bgr_o = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    # local contrast: CLAHE on L (gentle), blended
    lab = cv2.cvtColor(bgr_o, cv2.COLOR_BGR2LAB)
    cl = cv2.createCLAHE(clipLimit=P["clahe_clip"], tileGridSize=(P["clahe_tile"], P["clahe_tile"]))
    L2 = cl.apply(lab[..., 0]).astype(np.float32)
    mix = P["clahe_mix"] * (1 - 0.4 * face)                      # a little less on the face
    lab[..., 0] = np.clip(lab[..., 0] * (1 - mix) + L2 * mix, 0, 255).astype(np.uint8)
    f = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR).astype(np.float32)
    # unsharp on luminance with threshold (avoid amplifying noise / halos)
    g = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    gb = cv2.GaussianBlur(g, (0, 0), P["usm_sigma"])
    dtl = g - gb
    dtl = np.sign(dtl) * np.maximum(np.abs(dtl) - P["usm_thr"], 0)
    dtl = np.clip(dtl, -18, 18)
    f = f + (P["usm_amt"] * dtl)[..., None]
    f = np.clip(f, 0, 255)
    res = np.dstack([f.astype(np.uint8), im[..., 3]])
    res[..., :3][alpha == 0] = 0
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    cv2.imwrite(DST, res)
    fm = (face > 0.6) & a_in
    def lum(x): return float(cv2.cvtColor(x[..., :3], cv2.COLOR_BGR2GRAY)[fm].mean())
    print("face mean luma before/after:", round(lum(im), 1), round(lum(res), 1))
    print("figure mean luma before/after:",
          round(float(cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2GRAY)[a_in].mean()), 1),
          round(float(cv2.cvtColor(res[..., :3], cv2.COLOR_BGR2GRAY)[a_in].mean()), 1))
    # QA
    def comp(x):
        al = x[..., 3:] / 255.; return (x[..., :3] * al + 128 * (1 - al)).astype(np.uint8)
    b, r = comp(im), comp(res)
    s = 0.35
    sm = lambda x: cv2.resize(x, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    cv2.imwrite("work/relight/qa_full.png", np.hstack([sm(b), sm(r)]))
    cx, cy = int(hx), int(hy + 40)
    y0, x0 = max(cy - 250, 0), max(cx - 250, 0)
    cv2.imwrite("work/relight/qa_face.png", np.hstack([b[y0:y0 + 500, x0:x0 + 500], r[y0:y0 + 500, x0:x0 + 500]]))

if __name__ == "__main__":
    main()
