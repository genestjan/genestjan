"""Comic-pop sticker version of the hero cut-out. Classic filters only (no generative AI).
Usage: python src/make_comic_hero.py   (run from sky-highlight-project/)"""
import json, os
os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2, numpy as np
cv2.setNumThreads(2)

SRC = "work/upscale/hero_rgba_2x.orig.png"  # un-relit, natural colour (the relit file is posterised/blotchy)
OUT = "work/comic"
P = dict(bil_passes=1, bil_d=9, bil_sc=28, bil_ss=7, k=12, post_mix=0.0, skin_post_mix=0.0,
         sat=1.34, contrast=1.08, bright=1.08, green_boost=1.25, canny=(5, 16), ink_w=2.6, ink_strength=0.30, shadow_lift=0.45, shadow_fill=52,
         face_rx=0.095, face_ry=0.115, border_pct=2.2, line_pct=0.5, pad=150,
         shadow_off=(26, 32), shadow_sigma=16, shadow_op=0.30)

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def main():
    im = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
    H, W = im.shape[:2]
    bgr = im[..., :3]; alpha = im[..., 3].astype(np.float32) / 255
    # clean alpha: de-speckle + crisp
    a = cv2.GaussianBlur(alpha, (0, 0), 2.0)
    a = smoothstep(0.18, 0.55, a)
    # bleed colour outward so filters don't pull in matte colour
    m = (alpha > 0.9).astype(np.float32)
    num = cv2.GaussianBlur(bgr.astype(np.float32) * m[..., None], (0, 0), 12)
    den = cv2.GaussianBlur(m, (0, 0), 12)[..., None] + 1e-4
    fill = num / den
    base = np.where(m[..., None] > 0, bgr.astype(np.float32), fill).astype(np.uint8)

    # head position in 2x crop
    meta = json.load(open("work/upscale/hero_2x_meta.json")); bb = json.load(open("work/hero/bbox.json"))
    ox, oy = meta["crop_origin"]; hx, hy = (bb["head_centre"][0] - ox) * 2, (bb["head_centre"][1] - oy) * 2
    ys, xs = np.where(alpha > 0.5); subj_h = ys.max() - ys.min() + 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # face ellipse (centred slightly below head centre: covers hair + face)
    rx, ry = P["face_rx"] * subj_h, P["face_ry"] * subj_h
    d = np.sqrt(((xx - hx) / rx) ** 2 + ((yy - (hy + 0.15 * ry)) / ry) ** 2)
    face = 1 - smoothstep(0.80, 1.15, d)
    face = cv2.GaussianBlur(face, (0, 0), 6)

    # 1. colour pass
    sm = base.copy()
    for _ in range(P["bil_passes"]):
        sm = cv2.bilateralFilter(sm, P["bil_d"], P["bil_sc"], P["bil_ss"])
    sm = (sm * (1 - face[..., None]) + base * face[..., None]).astype(np.uint8)   # face keeps its own detail
    lab = cv2.cvtColor(sm, cv2.COLOR_BGR2LAB).astype(np.float32)
    inside = a > 0.5
    pts = lab[inside]; rng = np.random.default_rng(1)
    samp = pts[rng.choice(len(pts), min(150000, len(pts)), replace=False)]
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    _, _, cen = cv2.kmeans(samp, P["k"], None, crit, 3, cv2.KMEANS_PP_CENTERS)
    flat = lab.reshape(-1, 3)
    lbl = np.empty(len(flat), np.int32)
    for i in range(0, len(flat), 500000):
        c = flat[i:i + 500000]
        lbl[i:i + 500000] = np.argmin(((c[:, None, :] - cen[None]) ** 2).sum(-1), 1)
    post = cen[lbl].reshape(H, W, 3)
    post = cv2.bilateralFilter(post, 9, 12, 5)  # soften label boundaries / de-alias
    # skin mask (YCrCb) -> keep natural
    ycc = cv2.cvtColor(sm, cv2.COLOR_BGR2YCrCb)
    skin = ((ycc[..., 1] > 133) & (ycc[..., 1] < 175) & (ycc[..., 2] > 85) & (ycc[..., 2] < 130) & (ycc[..., 0] > 40)).astype(np.float32)
    skin = cv2.GaussianBlur(skin, (0, 0), 3)
    mix = P["post_mix"] * (1 - skin) + P["skin_post_mix"] * skin
    mix = mix * (1 - face) + 0.0 * face           # no posterisation on face
    bx, by, br = (bb["ball_centre"][0] - ox) * 2, (bb["ball_centre"][1] - oy) * 2, bb["ball_radius"] * 2
    ball = 1 - smoothstep(0.9, 1.1, np.sqrt((xx - bx) ** 2 + (yy - by) ** 2) / br)
    mix = mix * (1 - ball) + 0.35 * ball
    mix = mix[..., None]
    lab2 = lab * (1 - mix) + post * mix
    col = cv2.cvtColor(np.clip(lab2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
    # saturation / contrast, extra for neon green (non-skin)
    hsv = cv2.cvtColor(col, cv2.COLOR_BGR2HSV).astype(np.float32)
    h = hsv[..., 0]; green = smoothstep(25, 35, h) * (1 - smoothstep(50, 62, h))   # OpenCV hue 0..180
    satk = P["sat"] * (1 - face) + 1.14 * face + (P["green_boost"] - 1) * green
    hsv[..., 1] = np.clip(hsv[..., 1] * satk, 0, 255)
    vk = np.where(green > 0.3, 1.12, 1.0)
    hsv[..., 2] = np.clip(hsv[..., 2] * vk, 0, 255)
    col = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
    col = np.clip(col * P["bright"], 0, 255)
    # contrast around mid, mildly (S-curve keeps blacks rich); less on face
    c = P["contrast"] * (1 - face) + 1.05 * face
    col = np.clip((col - 110) * c[..., None] + 110, 0, 255)

    col = np.clip((col - 128) * (1 + 0.10 * ball[..., None]) + 128 - 12 * ball[..., None], 0, 255)

    # 2. ink lines (not on face)
    g = cv2.cvtColor(sm, cv2.COLOR_BGR2GRAY)
    g = cv2.GaussianBlur(g, (0, 0), 2.5)
    ed = cv2.Canny(g, *P["canny"])
    n, lab_cc, st, _ = cv2.connectedComponentsWithStats(ed, connectivity=8)
    keep = np.isin(lab_cc, np.where(st[:, cv2.CC_STAT_AREA] >= 40)[0][1:] if n > 1 else [])
    ed = (keep * 255).astype(np.uint8)
    L2 = lbl.reshape(H, W).astype(np.int32)
    dif = np.zeros((H, W), bool)
    cd = np.linalg.norm(cen[:, None] - cen[None], axis=-1)            # label-pair Lab distance
    for sh in ((0, 1), (1, 0)):
        nb = np.roll(L2, sh, (0, 1))
        dif |= (L2 != nb) & (cd[L2, nb] > 28)
    dif = cv2.morphologyEx(dif.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    dif = np.where(cv2.GaussianBlur(sm, (0, 0), 0.1).max(-1) > 0, dif, 0).astype(np.uint8)
    ed = np.maximum(ed, dif)
    n2, l2, st2, _ = cv2.connectedComponentsWithStats((ed > 0).astype(np.uint8), connectivity=8)
    big = np.where(st2[:, cv2.CC_STAT_AREA] >= 70)[0]; big = big[big > 0]
    ed = (np.isin(l2, big) * 255).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    ed = cv2.dilate(ed, k)
    ink = cv2.GaussianBlur(ed.astype(np.float32) / 255, (0, 0), 1.0)
    ink = smoothstep(0.25, 0.75, ink)
    # keep ink away from silhouette edge (outline handles it) and off the face
    rim = np.clip(a - cv2.erode(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))), 0, 1)
    rim = smoothstep(0.2, 0.8, cv2.GaussianBlur(rim, (0, 0), 1.2))
    ink = np.maximum(ink * cv2.erode(a, np.ones((5, 5), np.uint8)), rim * 0.9) * (1 - face)
    ink_col = np.array([28, 12, 14], np.float32)  # near-black, slightly warm (BGR)
    col = col * (1 - ink[..., None] * P["ink_strength"]) + ink_col * ink[..., None] * P["ink_strength"]

    # optional subtle halftone in darkest non-skin kit shadows
    L = lab[..., 0]
    dark = (1 - smoothstep(30, 60, L)) * (1 - skin) * (1 - face) * a
    th = np.deg2rad(45); sp = 13.0
    u = (xx * np.cos(th) + yy * np.sin(th)) / sp; v = (-xx * np.sin(th) + yy * np.cos(th)) / sp
    dist = np.sqrt((u - np.round(u)) ** 2 + (v - np.round(v)) ** 2)
    dots = (1 - smoothstep(0.20, 0.30, dist)) * dark * (ink < 0.3)
    # halftone dot lift removed (it muddied the jersey on the relit hero)
    col = np.clip(col, 0, 255)
    # natural-colour lift: open up the near-black kit/hair so folds and detail read (gamma + small fill)
    cn = col / 255.0
    lifted = np.clip(255 * cn ** P["shadow_lift"] + P["shadow_fill"] * (1 - cn) ** 3, 0, 255)
    wl = ((1 - face) * (1 - 0.85 * skin))[..., None]       # keep face and skin as shot, lift only kit / hair
    col = col * (1 - wl) + lifted * wl

    # 3. sticker outline
    pad = P["pad"]; R = P["border_pct"] / 100 * subj_h; Lw = P["line_pct"] / 100 * subj_h
    Hc, Wc = H + 2 * pad, W + 2 * pad
    A = np.zeros((Hc, Wc), np.float32); A[pad:pad + H, pad:pad + W] = a
    mask = (A > 0.4).astype(np.uint8)
    # bridge ball to boot (capsule) so the ball is part of ONE sticker silhouette
    bxo, byo, bro = int(bx + pad), int(by + pad), int(br)
    sub = np.zeros_like(mask); sub[pad:pad + H, pad:pad + W] = (a > 0.5)
    ballm = np.zeros_like(mask); cv2.circle(ballm, (bxo, byo), bro, 1, -1)
    rest = sub & (1 - ballm)
    ry_, rx_ = np.where(rest > 0)
    dd_ = (ry_ - byo) ** 2 + (rx_ - bxo) ** 2; k_ = np.argmin(dd_)
    cv2.line(mask, (bxo, byo), (int(rx_[k_]), int(ry_[k_])), 1, int(bro * 0.9))
    dist = cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)
    s0 = cv2.GaussianBlur((dist <= R).astype(np.float32), (0, 0), 10)
    wb = (s0 > 0.5).astype(np.uint8)
    sd = cv2.distanceTransform(1 - wb, cv2.DIST_L2, 5) - cv2.distanceTransform(wb, cv2.DIST_L2, 5)
    white = np.maximum(np.clip(0.5 - sd, 0, 1), A)
    black = np.maximum(np.clip(Lw + 0.5 - sd, 0, 1), white)
    ncomp = cv2.connectedComponents((white > 0.5).astype(np.uint8))[0] - 1
    print("white components:", ncomp)
    shadow = np.zeros_like(black)
    dx, dy = P["shadow_off"]
    M = np.float32([[1, 0, dx], [0, 1, dy]])
    shadow = cv2.warpAffine(black, M, (Wc, Hc))
    shadow = cv2.GaussianBlur(shadow, (0, 0), P["shadow_sigma"]) * P["shadow_op"]

    F = np.zeros((Hc, Wc, 3), np.float32); F[pad:pad + H, pad:pad + W] = col
    def build(with_shadow):
        rgb = np.zeros((Hc, Wc, 3), np.float32); al = np.zeros((Hc, Wc), np.float32)
        if with_shadow:
            al = shadow.copy()                                   # shadow colour = black
        # black line
        rgb = rgb * (1 - black[..., None]) + np.array([18, 10, 12], np.float32) * black[..., None]
        al = al * (1 - black) + black
        rgb = rgb * (1 - white[..., None]) + 255 * white[..., None]
        al = al * (1 - white) + white
        rgb = rgb * (1 - A[..., None]) + F * A[..., None]
        al = al * (1 - A) + A
        out = np.dstack([np.clip(rgb, 0, 255), np.clip(al, 0, 1) * 255]).astype(np.uint8)
        return out
    os.makedirs(OUT, exist_ok=True)
    cv2.imwrite(f"{OUT}/hero_comic_rgba.png", build(True))
    cv2.imwrite(f"{OUT}/hero_comic_noshadow_rgba.png", build(False))
    json.dump(dict(source=SRC, scale_vs_2x_crop=1.0, scale_vs_original=2,
                   origin_offset_in_2x_crop=[-pad, -pad], size=[Wc, Hc],
                   origin_in_original_frame=[ox - pad / 2, oy - pad / 2],
                   pad=pad, subject_height_px=int(subj_h), white_border_px=round(float(R), 1),
                   black_line_px=round(float(Lw), 1), shadow_offset=P["shadow_off"],
                   head_centre_in_output=[hx + pad, hy + pad], params={k: v for k, v in P.items()}),
              open(f"{OUT}/hero_comic_meta.json", "w"), indent=1)
    # QA composites
    for name, bgc in (("grey", None), ("rainbow", "rb")):
        if bgc:
            xg = np.linspace(0, 1, Wc)[None, :] * np.ones((Hc, 1)); yg = np.linspace(0, 1, Hc)[:, None]
            hh = ((xg * 180 + yg * 60) % 180).astype(np.uint8)
            bg = cv2.cvtColor(np.dstack([hh, np.full_like(hh, 255), np.full_like(hh, 255)]), cv2.COLOR_HSV2BGR).astype(np.float32)
        else:
            bg = np.full((Hc, Wc, 3), 128, np.float32)
        o = build(True); al = o[..., 3:4] / 255.
        comp = (o[..., :3] * al + bg * (1 - al)).astype(np.uint8)
        cv2.imwrite(f"{OUT}/qa_{name}.png", comp)
        cx, cy = int(hx + pad), int(hy + pad)
        cv2.imwrite(f"{OUT}/qa_{name}_face.png", comp[cy - 200:cy + 200, cx - 200:cx + 200])
        cv2.imwrite(f"{OUT}/qa_{name}_small.png", cv2.resize(comp, None, fx=.45, fy=.45, interpolation=cv2.INTER_AREA))

if __name__ == "__main__":
    main()
