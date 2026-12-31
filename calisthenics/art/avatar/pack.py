"""Packs MakeHuman's CC0 body, shapes and skeleton for the app, with hair cut from CC0 VRoid sample characters.

    python pack.py <makehuman data folder> <out folder> <folder of .vrm files>

Everything read here is CC0: MakeHuman community assets, and VRoid's own samples whose files say licenseName CC0.
A file that says anything else is refused. Lengths become metres, Y up, facing +Z.
The body under the clothes is left out: the app never shows an undressed body, so those faces are not shipped.
"""
import json, os, struct, sys
import numpy as np

MH, OUT, VRM = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
S = .1

# ---------- the base mesh ----------
V, VT, groups, g = [], [], {}, None
for l in open(f'{MH}/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('g '): g = l[2:].strip()
    elif l.startswith('f '): groups.setdefault(g, []).append([tuple(int(x) - 1 for x in p.split('/')[:2]) for p in l.split()[1:]])
V, VT = np.array(V), np.array(VT); N = len(V)
CACHE = f'{MH}/shapes.npz'; known = dict(np.load(CACHE)) if os.path.exists(CACHE) else {}
def target(name):
    if name in known: return known[name] * S
    d = np.zeros((N, 3), 'f4')
    for l in open(f'{MH}/t/{name}.target'):
        if l[0] in '#\n': continue
        p = l.split(); d[int(p[0])] = [float(x) for x in p[1:4]]
    known[name] = d; return d * S
base = V * S

# ---------- bones: 163 in, 54 out ----------
sk = json.load(open(f'{MH}/default.mhskel')); W = json.load(open(f'{MH}/default_weights.mhw'))['weights']
KEEP = [('hips', 'root', None), ('spine1', 'spine05', 'hips'), ('spine2', 'spine03', 'spine1'), ('chest', 'spine01', 'spine2'), ('neck', 'neck01', 'chest'), ('head', 'head', 'neck')]
for s in 'LR':
    KEEP += [(f'clav{s}', f'clavicle.{s}', 'chest'), (f'arm{s}', f'upperarm01.{s}', f'clav{s}'), (f'fore{s}', f'lowerarm01.{s}', f'arm{s}'), (f'twist{s}', f'lowerarm02.{s}', f'fore{s}'), (f'hand{s}', f'wrist.{s}', f'twist{s}')]
    for f in range(1, 6):
        for j in range(1, 4): KEEP.append((f'f{f}{j}{s}', f'finger{f}-{j}.{s}', f'hand{s}' if j == 1 else f'f{f}{j - 1}{s}'))
    KEEP += [(f'thigh{s}', f'upperleg01.{s}', 'hips'), (f'shin{s}', f'lowerleg01.{s}', f'thigh{s}'), (f'foot{s}', f'foot.{s}', f'shin{s}'), (f'toe{s}', f'toe2-1.{s}', f'foot{s}')]
names = [k[0] for k in KEEP]; index = {k[1]: i for i, k in enumerate(KEEP)}
def owner(b):
    if b.startswith('toe'): return index[f'toe2-1.{b[-1]}']
    if b.startswith('pelvis'): return 0
    while b not in index: b = sk['bones'][b]['parent']
    return index[b]
wt = np.zeros((N, len(KEEP)))
for b, rows in W.items():
    o = owner(b)
    for i, w in rows: wt[int(i), o] += w
wt /= np.maximum(wt.sum(1, keepdims=True), 1e-9)
joint_ids = [sk['joints'][sk['bones'][k[1]]['head']] for k in KEEP] + [sk['joints'][sk['bones'][b]['tail']] for b in ('head', 'toe2-3.L', 'toe2-3.R', 'finger3-3.L', 'finger3-3.R')]
ground = [i for f in groups['joint-ground'] for i, _ in f]
J = lambda P: np.array([P[ids].mean(0) for ids in joint_ids] + [P[sorted(set(ground))].mean(0)])

# ---------- which faces are shipped ----------
ref = base + target('macrodetails/universal-male-young-averagemuscle-averageweight') + target('macrodetails/caucasian-male-young')
jr = J(ref); jp = {n: jr[i] for i, n in enumerate(names)}
dom = wt.argmax(1); bone = np.array(names)[dom]
def normals(P, faces):
    n = np.zeros_like(P)
    for q in (np.array([f for f in faces if len(f) == 4]),):
        a, b, c, d = (P[q[:, k]] for k in range(4)); m = np.cross(c - a, d - b)
        for k in range(4): np.add.at(n, q[:, k], m)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
fb = [[p[0] for p in f] for f in groups['body']]; ft = [[p[0] for p in f] for f in groups['helper-tights']]
nr = normals(ref, fb); nt = normals(ref, ft); nr = np.where(np.abs(nr).sum(1, keepdims=True) > 0, nr, nt)
y = ref[:, 1]; ax = np.abs(ref[:, 0])
waist, ankle, collar = jp['spine1'][1], jp['footL'][1] + .07, jp['neck'][1]
# How far inside the cloth a point is, in metres: the app cuts at 0, so necks and armholes are smooth lines, not steps of faces.
def edge_top(p):
    x, yy, zz = abs(p[0]), p[1], p[2]; front = zz > jp['neck'][2]
    neck = (np.hypot(x / .082, max(0, collar + .035 - yy) / (.125 if front else .075)) - 1) * .07 if yy < collar + .035 else -.04
    arm = .148 + .03 * np.clip((jp['armL'][1] + .02 - yy) / .13, 0, 1) - x
    # under the arm the cloth is cut in one round line that lies on the ribs, not in the fold, so it stays smooth when the arm goes up
    k = jp['armL'][0] / .251
    if x > jp['armL'][0] - .09 * k: arm = min(arm, (np.hypot((yy - jp['armL'][1] + .045 * k) / (.105 * k), (zz - jp['armL'][2]) / (.088 * k)) - 1) * .09 * k)
    return min(neck, arm)
edge = np.array([edge_top(p) for p in ref])
cover = set('hips spine1 spine2 chest thighL thighR shinL shinR clavL clavR'.split())
hidden = np.array([bone[i] in cover and y[i] > ankle + .035 and (y[i] < waist or edge[i] > .028) for i in range(N)])
body = [f for f in groups['body'] if not all(hidden[p[0]] for p in f)]
tights = groups['helper-tights']
mid = lambda f: np.mean([ref[p[0]] for p in f], 0)
leg = lambda f: any(bone[p[0]] in ('thighL', 'thighR', 'shinL', 'shinR', 'hips', 'spine1') for p in f)
pants = [f for f in tights if leg(f) and ankle - .005 < mid(f)[1] < waist + .02]
top = [f for f in tights if waist - .075 < mid(f)[1] and max(edge[p[0]] for p in f) > -.02 and not any(bone[p[0]][:4] in ('fore', 'twis', 'hand', 'head') for p in f)]
# Marks for colour: the side stripe of the trousers, and the wraps on hands and ankles.
mark = np.zeros(N)
for i in range(N):
    b, s = bone[i], 'L' if ref[i][0] > 0 else 'R'
    if b[:-1] in ('thigh', 'shin'):
        a, z = jp[b], jp[('shin' if b[:-1] == 'thigh' else 'foot') + s]; t = np.clip((ref[i] - a) @ (z - a) / ((z - a) @ (z - a)), 0, 1); d = ref[i] - a - t * (z - a); mark[i] = np.clip(1 - abs(np.degrees(np.arctan2(d[2], abs(d[0]) if d[0] * a[0] > 0 else -abs(d[0])))) / 60, 0, 1)
    if b[:-1] in ('fore', 'twist', 'hand') or b[0] == 'f' and b[1].isdigit() and b[2] == '1':
        a, z = jp[f'fore{s}'], jp[f'hand{s}']; t = (ref[i] - a) @ (z - a) / ((z - a) @ (z - a)); mark[i] = np.clip((t - .42) / .16, 0, 1) if b[0] != 'f' or b.startswith('fore') else 1 if b[1] != '1' and b[2] == '1' and (ref[i] - jp[b]) @ (jp[b[:2] + '2' + s] - jp[b]) < .0002 else 0
    if b[:-1] == 'foot' or b[:-1] == 'shin' and y[i] < ankle + .05: mark[i] = 1 if (ref[i] - jp[f'foot{s}'])[2] < .075 else 0

# ---------- muscles, painted by where a point sits on its bone ----------
MUSCLES = ['', 'Abs', 'Side abs', 'Lower back', 'Hip flexors', 'Chest', 'Front shoulders', 'Side shoulders', 'Rear shoulders', 'Biceps', 'Triceps', 'Forearms and grip', 'Lats', 'Upper back', 'Glutes', 'Quads', 'Hamstrings', 'Calves']
zone = np.zeros(N, int); zk = np.zeros(N)
def along(i, a, b): d = jp[b] - jp[a]; return float((ref[i] - jp[a]) @ d / (d @ d))
bump = lambda t, lo, hi: float(np.clip(min((t - lo) / .12, (hi - t) / .12), 0, 1))
for i in range(N):
    b, n, s = bone[i], nr[i], 'L' if ref[i][0] > 0 else 'R'; z, k = '', 0
    if b in ('hips', 'spine1', 'spine2', 'chest') or b.startswith('clav'):
        t = (y[i] - jp['hips'][1]) / (jp['neck'][1] - jp['hips'][1])
        if n[2] > .15:
            if t > .62: z, k = 'Chest', bump(t, .6, .98) * min(1, n[2] * 1.6)
            elif ax[i] < .085: z, k = 'Abs', bump(t, .0, .7)
            else: z, k = 'Side abs', bump(t, .1, .66)
            if t < .1 and ax[i] > .05: z, k = 'Hip flexors', .8
        else:
            if t < .08: z, k = 'Glutes', min(1, -n[2] * 1.6 + .2)
            elif t < .42: z, k = ('Lower back', bump(t, .05, .5)) if ax[i] < .08 else ('Side abs', .6)
            elif t < .8 and ax[i] > .05: z, k = 'Lats', bump(t, .36, .92)
            else: z, k = 'Upper back', bump(t, .5, 1.1)
    if b.startswith('arm') or (b.startswith('clav') and ax[i] > .15):
        t = along(i, f'arm{s}', f'fore{s}')
        if t < .38:
            z = 'Front shoulders' if n[2] > .45 else 'Rear shoulders' if n[2] < -.45 else 'Side shoulders'; k = bump(t, -.35, .46)
        else: z, k = ('Biceps', bump(t, .28, .98)) if n[2] > 0 else ('Triceps', bump(t, .22, 1.0))
    if b.startswith(('fore', 'twist')): z, k = 'Forearms and grip', bump(along(i, f'fore{s}', f'hand{s}'), .02, 1.05)
    if b.startswith('thigh'):
        t = along(i, f'thigh{s}', f'shin{s}')
        if n[2] > .1: z, k = ('Hip flexors', .8) if t < .13 else ('Quads', bump(t, .1, .98))
        else: z, k = ('Glutes', 1) if t < .22 else ('Hamstrings', bump(t, .16, .98))
    if b.startswith('shin') and n[2] < .25: z, k = 'Calves', bump(along(i, f'shin{s}', f'foot{s}'), .02, .72)
    zone[i], zk[i] = MUSCLES.index(z), k

LIPS, NOSTRIL = 493, 311   # points of the base mesh on the middle line: where the lips meet, and the base of the nose
# ---------- the eyes are drawn, so the sockets are closed with a smooth patch ----------
EYE = ref[sorted({v for f in groups['joint-l-eye'] for v, _ in f})].mean(0); EY = EYE[1]
socket = lambda i, s: ((s * ref[i][0] - EYE[0]) / .0235) ** 2 + ((ref[i][1] - EY) / .0185) ** 2 < 1 and ref[i][2] > .06
extra, extra_face, extra_ref = [], [], []
for s in (1, -1):
    gone = [f for f in body if all(socket(p[0], s) for p in f)]; gid = {id(f) for f in gone}
    e1 = {(f[k][0], f[(k + 1) % len(f)][0]) for f in gone for k in range(len(f))}; kept = {(f[k][0], f[(k + 1) % len(f)][0]) for f in body if id(f) not in gid for k in range(len(f))}
    rim = {a: b for a, b in e1 if (b, a) in kept}
    loops = []
    while rim:
        a = next(iter(rim)); loop = [a]; b = rim.pop(a)
        while b != a: loop.append(b); b = rim.pop(b)
        loops.append(loop)
    loop = max(loops, key=len); print('eye rim', [len(l) for l in loops]); body = [f for f in body if id(f) not in gid]
    B = ref[loop][:, :2]; c = B.mean(0); R = len(loop); first = N + len(extra); K = 5
    def mean_value(q):
        d = B - q; r = np.linalg.norm(d, axis=1); a = np.array([np.arctan2(d[k][0] * d[(k + 1) % R][1] - d[k][1] * d[(k + 1) % R][0], d[k] @ d[(k + 1) % R]) for k in range(R)]); w = np.array([(np.tan(a[k - 1] / 2) + np.tan(a[k] / 2)) / r[k] for k in range(R)]); return w / w.sum()
    for k in range(1, K + 1):
        for m in range(R if k < K else 1): extra.append((loop, mean_value(c + (B[m] - c) * (1 - k / K))))
    ring = lambda k, m: loop[m % R] if k == 0 else first + (k - 1) * R + m % R if k < K else first + (K - 1) * R
    for k in range(K):
        for m in range(R): extra_face.append([(ring(k, m), 0), (ring(k, m + 1), 0), (ring(k + 1, m + 1), 0)] + ([(ring(k + 1, m), 0)] if k < K - 1 else []))
body += extra_face
grow = lambda a: np.concatenate([a, np.array([w @ a[l] for l, w in extra])])
ref_all, wt_all = grow(ref), grow(wt); zone_all, zk_all, mark_all, edge_all = (np.concatenate([a, np.full(len(extra), v)]) for a, v in ((zone, 0), (zk, 0), (mark, 0), (edge, -.04)))
mid_line = [i for i in range(13380) if abs(ref[i][0]) < .0016 and ref[i][2] > .1 and bone[i] == 'head']; nose = max(mid_line, key=lambda i: ref[i][2])
lip = ref[sorted({v for f in groups['joint-mouth'] for v, _ in f})].mean(0)[1]; under = [i for i in mid_line if ref[i][1] < lip - .02]; chin = min(under, key=lambda i: ref[i][1] - ref[i][2] * .6)

# ---------- one list of source points: everything the app has to move when a shape changes ----------
parts = {'body': body, 'pants': pants, 'top': top}
prox = {}

# ---------- drawn hair: tapered locks grown from the scalp ----------
top_y = jr[len(names)][1]; hj = jr[names.index('head')]; crown = hj * .5 + jr[len(names)] * .5; crown[0] = 0
heads = [i for i in range(13380) if bone[i] == 'head' and nr[i] @ (ref[i] - crown) > 0]
def scalp(p):
    d = p - crown; az = np.degrees(np.arctan2(abs(d[0]), d[2]))  # 0 is the face, 180 the back
    return p[1] > np.interp(az, [0, 28, 48, 62, 78, 100, 130, 180], [top_y - .05, top_y - .052, top_y - .07, top_y - .10, top_y - .125, top_y - .118, top_y - .165, top_y - .185])
hs = {i for i in heads if scalp(ref[i])}; cap = [f for f in groups['body'] if all(p[0] in hs for p in f)]
H = np.array([ref[i] for i in heads]); SKULL = np.array([np.abs(H[:, 0][(H[:, 1] > EY + .02)]).max(), top_y - crown[1], .5 * (H[:, 2].max() - H[:, 2].min())]) * 1.02; print('skull', SKULL, crown, 'eye', EYE, 'chin', ref[chin], 'nose', ref[nose], 'lip', lip)
TILT = np.radians(22); AX = np.array([0, np.cos(TILT), -np.sin(TILT)]); FW = np.array([0, np.sin(TILT), np.cos(TILT)]); SD = np.array([1., 0, 0])
crown[2] = .5 * (H[:, 2].max() + H[:, 2].min()) - .004
def on(lat, az, h):
    """A point over the skull. lat 0 is the whorl at the back of the crown, az 0 the face, 90 the left ear."""
    a, b = np.radians(lat), np.radians(az); d = AX * np.cos(a) + (FW * np.cos(b) + SD * np.sin(b)) * np.sin(a); return crown + d * SKULL * (1 + h)
tree_ids = np.array(heads)
def clumps(rows, seg=10, across=4):
    """Each row is one big lock of a drawing: az0, az1, lat0, lat1, width, h0, h1, thickness. Wide in the middle, a point at the end."""
    P, T, F, out = [], [], [], []
    for az0, az1, l0, l1, w, h0, h1, th, drop in rows:
        path = []
        for k in range(seg + 1):
            t = k / seg; lat = l0 + (l1 - l0) * t; az = az0 + (az1 - az0) * t ** 1.5; q = on(min(lat, 128), az, h0 + (h1 - h0) * t ** 2 + .05 * np.sin(np.pi * t)); q = q + np.array([0, -1, 0]) * max(0, lat - 128) * .0021 + np.array([0, -drop, 0]) * t ** 3; path.append(q)
        path = np.array(path); tang = np.gradient(path, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True); b = len(P)
        for k in range(seg + 1):
            t = k / seg; prof = (.55 + .45 * np.sin(min(1, t / .4) * np.pi / 2)) if t < .4 else max(0, 1 - ((t - .4) / .6) ** 1.7) ** .85
            n = (path[k] - crown) / SKULL; n /= np.linalg.norm(n); n -= tang[k] * (n @ tang[k]); n /= np.linalg.norm(n); side = np.cross(tang[k], n); hw = w * .5 * max(prof, .015)
            for m in range(across + 1):
                x = 2 * m / across - 1; P.append(path[k] + side * x * hw + n * (th * prof * (1 - x * x) - (x * hw) ** 2 / .17)); T.append([m / across, 1 - t])
        for k in range(seg):
            for m in range(across): a = b + k * (across + 1) + m; F.append([(a + z,) * 2 for z in (0, 1, across + 2, across + 1)])
    for q in P: i = tree_ids[np.argmin(((ref[tree_ids] - q) ** 2).sum(1))]; out.append(([i] * 3, [1, 0, 0], list((q - ref[i]) / S)))
    seen, off = {}, len(P)
    for f in cap:
        ids = []
        for v, _ in f:
            if v not in seen: seen[v] = off + len(seen); out.append(([v] * 3, [1, 0, 0], list(nr[v] * .005 / S))); T.append([.5, .75])
            ids.append((seen[v],) * 2)
        F.append(ids)
    return dict(T=np.array(T), F=F, scale=[None] * 3, rows=out)
def layer(rng, n, az, l0, l1, w, h0, h1, th, sweep=0, jit=.12, drop=0.):
    """A row of locks side by side. l1 and sweep may be functions of where the lock grows."""
    v = lambda x, a: x(a) if callable(x) else x; rows = []
    for k in range(n):
        a = az[0] + (az[1] - az[0]) * (k + .5 + rng.uniform(-.3, .3)) / n; j = lambda: 1 + rng.uniform(-jit, jit)
        rows.append((a, a + v(sweep, a) * j(), v(l0, a) * j(), v(l1, a) * j(), w * j(), h0, v(h1, a) * j(), th, v(drop, a) * j()))
    return rows
def style(name):
    r = np.random.default_rng(4); L = lambda *a, **k: layer(r, *a, **k)
    if name == 'tousled': return L(11, (100, 260), 50, lambda a: 150 - 12 * abs(np.sin(a * .11)), .036, .03, .13, .006) + L(3, (62, 100), 35, 122, .036, .05, .10, .006) + L(3, (-100, -62), 35, 122, .036, .05, .10, .006) + L(9, (75, 285), 12, 104, .05, .08, .2, .008, sweep=lambda a: 14) + L(7, (30, 330), 4, 70, .046, .12, .27, .008, sweep=22) + L(7, (-52, 56), 14, lambda a: 112 + 10 * abs(np.sin(a * .06)), .042, .10, .15, .007, sweep=lambda a: -16 if a > -14 else -5) + L(4, (-40, 50), 26, 121, .013, .15, .19, .004, sweep=-18) + L(4, (0, 360), 6, 58, .012, .16, .42, .003, sweep=30)
    if name == 'spike': return L(9, (100, 260), 50, 138, .044, .03, .16, .006) + L(3, (60, 100), 35, 112, .034, .05, .14, .006) + L(3, (-100, -60), 35, 112, .034, .05, .14, .006) + L(10, (60, 300), 14, 92, .05, .08, .5, .01) + L(9, (0, 360), 4, 52, .046, .1, .62, .01) + L(9, (-66, 66), 92, 24, .040, .02, .5, .009, sweep=lambda a: a * .25) + L(7, (-50, 50), 62, 18, .042, .06, .62, .009) + L(4, (-40, 34), 74, 116, .02, .06, .12, .005, sweep=14)
    if name == 'swept': return L(9, (100, 260), 50, 142, .046, .03, .09, .006) + L(3, (62, 100), 35, 118, .036, .05, .09, .006) + L(3, (-100, -62), 35, 112, .034, .05, .09, .006) + L(9, (80, 280), 12, 108, .05, .08, .18, .008) + L(10, (-62, 62), lambda a: 22 + max(0, 30 - a) * .2, lambda a: 98 + max(0, a) * .35, .05, .12, .24, .01, sweep=62) + L(4, (-30, 40), 30, 108, .013, .2, .3, .004, sweep=58)
    if name == 'wild': return L(11, (75, 285), 50, 176, .05, .04, .22, .007) + L(4, (52, 105), 32, 158, .042, .06, .16, .007) + L(4, (-105, -52), 32, 158, .042, .06, .16, .007) + L(11, (60, 300), 10, 142, .052, .1, .42, .009, sweep=12) + L(9, (0, 360), 4, 84, .05, .14, .46, .01, sweep=20) + L(7, (-52, 54), 14, 122, .042, .11, .18, .007, sweep=-14) + L(5, (0, 360), 8, 100, .014, .2, .55, .004)
    if name == 'long': return L(13, (72, 288), 40, 300, .06, .04, .05, .007) + L(3, (50, 78), 24, 268, .044, .06, .07, .007, sweep=8) + L(3, (-78, -50), 24, 268, .044, .06, .07, .007, sweep=-8) + L(12, (50, 310), 6, 280, .064, .09, .1, .009) + L(9, (-46, 50), 10, lambda a: 112 + abs(a) * .25, .036, .09, .13, .006, sweep=lambda a: np.sign(a + 8) * 8)
    if name == 'bob': return L(13, (72, 288), 36, 168, .06, .05, .12, .008) + L(3, (50, 78), 22, 172, .046, .07, .1, .008, sweep=-6) + L(3, (-78, -50), 22, 172, .046, .07, .1, .008, sweep=6) + L(12, (50, 310), 6, 156, .064, .1, .16, .01) + L(9, (-46, 48), 8, 113, .036, .09, .12, .006, jit=.05)
    if name == 'ponytail': return L(12, (58, 302), 118, 14, .054, .02, .1, .006) + L(5, (56, 104), 100, 12, .046, .03, .1, .006) + L(5, (-104, -56), 100, 12, .046, .03, .1, .006) + L(9, (140, 220), 6, 250, .05, .24, .42, .012, sweep=lambda a: (180 - a) * .5) + L(6, (-50, 50), 12, lambda a: 106 + abs(a) * .5, .038, .08, .13, .006, sweep=lambda a: np.sign(a + 14) * 16) + L(2, (58, 70), 40, 170, .018, .07, .1, .004) + L(2, (-70, -58), 40, 170, .018, .07, .1, .004)
    if name == 'afro':
        rows = []
        for k in range(150): lat = np.degrees(np.arccos(1 - 1.55 * (k + .5) / 150)); az = k * 137.508; rows += [(az, az + 40, max(2, lat - 13), lat + 13, .05, .3, .3, .02, 0.)] if lat < 62 or abs((az + 180) % 360 - 180) > 62 else []
        return rows
    return []
STYLES = ('tousled', 'spike', 'swept', 'wild', 'long', 'bob', 'ponytail', 'afro', 'buzz')

# ---------- hair from VRoid's CC0 samples: hundreds of separate locks, each two strips back to back ----------
def vrm(name):
    b = open(f'{VRM}/{name}.vrm', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); B = b[28 + n:]
    if g['extensions']['VRM']['meta'].get('licenseName') != 'CC0': sys.exit(f'{name} is not CC0')
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: 'f4', 5123: 'u2', 5125: 'u4'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        w = np.dtype(t).itemsize * c; st = v.get('byteStride') or w; r = np.frombuffer(B, 'u1', st * (a['count'] - 1) + w, v.get('byteOffset', 0) + a.get('byteOffset', 0)); r = np.lib.stride_tricks.as_strided(r, (a['count'], w), (st, 1)).copy().view(t); return r.reshape(-1, c) if c > 1 else r.ravel()
    out = {}
    for m in g['meshes']:
        for q in m['primitives']:
            ix = acc(q['indices']).astype(int); P = acc(q['attributes']['POSITION']) * [-1, 1, -1]; T = acc(q['attributes']['TEXCOORD_0']); u, inv = np.unique(ix, return_inverse=True)   # VRoid looks along -Z
            out.setdefault(g['materials'][q['material']]['name'], []).append((P[u], T[u], inv.reshape(-1, 3)))
    return out
def head_box(P, eye):
    up = P[P[:, 1] > eye]; brow = P[(P[:, 1] > eye + .025) & (P[:, 1] < eye + .05) & (abs(P[:, 0]) < .02)]; return dict(eye=eye, top=up[:, 1].max(), x=abs(up[:, 0]).max(), front=brow[:, 2].max(), back=up[:, 2].min())
def locks(name, mats, rings=9, bend=None, skip=None):
    """All the locks of the chosen materials, moved from their head to ours. `rings` keeps a phone happy; `bend` reshapes a lock along its length."""
    M = vrm(name); eye = np.concatenate([p for p, _, _ in next(v for k, v in M.items() if 'EyeIris' in k)])[:, 1]; skin = np.concatenate([p for k, v in M.items() if k.endswith('_SKIN') for p, _, _ in v]); A = head_box(skin, eye.mean()); O = head_box(np.array([ref[i] for i in heads]), EY)
    def move(P):
        Q = P.copy(); Q[:, 0] *= O['x'] / A['x'] * 1.03; Q[:, 1] = O['eye'] + (P[:, 1] - A['eye']) * (O['top'] - O['eye']) / (A['top'] - A['eye']); Q[:, 2] = O['back'] + (P[:, 2] - A['back']) * (O['front'] - O['back']) / (A['front'] - A['back']); return Q
    V, T, F = [], [], []
    for k, prims in M.items():
        if not any(k.endswith(m) for m in mats): continue
        for P, U, I in prims:
            par = list(range(len(P)))   # one lock at a time: points that share a face
            def root(a):
                while par[a] != a: par[a] = par[par[a]]; a = par[a]
                return a
            for a, b, c in I: par[root(b)] = root(a); par[root(c)] = root(a)
            rt = np.array([root(i) for i in range(len(P))])
            for r in np.unique(rt):
                ids = np.where(rt == r)[0]; v = np.round(U[ids, 1], 4); lv = np.unique(v); row = [ids[v == x][np.argsort(U[ids[v == x], 0], kind='stable')] for x in lv]; n = len(row[0]); base_ = len(V)
                if n < 3 or any(len(x) != n for x in row): row = None
                Q = move(P[ids])
                if skip and skip(Q): continue
                if row is None:   # not a plain tube: kept as it is
                    m = {x: base_ + j for j, x in enumerate(ids)}; u = U[ids]; lo, hi = u.min(0), u.max(0); V += list(Q); T += [((a - lo[0]) / max(hi[0] - lo[0], 1e-6), 1 - (b - lo[1]) / max(hi[1] - lo[1], 1e-6)) for a, b in u]; F += [[(m[x],) * 2 for x in t] for t in I if t[0] in m]; continue
                if len(row) == 1: continue   # the little lid on the end of a lock, never seen
                keep = np.unique(np.round(np.linspace(0, len(row) - 1, min(len(row), rings))).astype(int)); R = np.array([move(P[row[j]]) for j in keep])
                t = keep / (len(row) - 1)
                if bend is not None: R = bend(R, t)
                kin = strands(R, t)
                # which way round the ring runs decides which side is out
                for R in kin:
                    for j in range(len(keep)):
                        for i in range(n): V.append(R[j, i]); T.append((i / (n - 1), 1 - t[j]))
                tr = np.array([t for t in I[np.isin(I[:, 0], ids)]]); W = move(P); nt = np.cross(W[tr[:, 1]] - W[tr[:, 0]], W[tr[:, 2]] - W[tr[:, 0]]); ct = W[tr].mean(1); G = np.array([move(P[row[j]]) for j in keep]); mid = max(0, len(keep) // 2 - 1)
                q0 = np.cross(G[mid, 1] - G[mid, 0], G[mid + 1, 1] - G[mid, 0]); flip = q0 @ nt[np.argmin(((ct - (G[mid, 0] + G[mid + 1, 1]) / 2) ** 2).sum(1))] < 0   # the same side stays out
                for s0 in range(base_, base_ + len(kin) * len(keep) * n, len(keep) * n):
                  for j in range(len(keep) - 1):
                    for i in range(n - 1): f = [s0 + j * n + i, s0 + j * n + i + 1, s0 + (j + 1) * n + i + 1, s0 + (j + 1) * n + i]; F.append([(x,) * 2 for x in (f[::-1] if flip else f)])
    V = np.array(V); cap_ = clumps([]); k = len(V); out = []
    for i0 in range(0, k, 512): out += [([tree_ids[j]] * 3, [1, 0, 0]) for j in np.argmin(((V[i0:i0 + 512, None] - ref[tree_ids][None]) ** 2).sum(2), 1)]
    rows = [(r, b, list((q - ref[r[0]]) / S)) for (r, b), q in zip(out, V)]
    return dict(T=np.concatenate([np.array(T), cap_['T']]), F=F + [[(a + k, b + k) for a, b in f] for f in cap_['F']], scale=[None] * 3, rows=rows + cap_['rows'])
def strands(R, t):
    """The fringe is drawn as many thin points, not a few wide ones: a lock that ends in front of the face is split into three of different lengths."""
    c = R.mean(1); tip = c[-1]
    if tip[2] < crown[2] + .045 or tip[1] > EY + .075 or abs(tip[0]) > .075: return [R]
    a = R[np.arange(len(R)), R[:, :, 0].argmax(1)] - R[np.arange(len(R)), R[:, :, 0].argmin(1)]; half = np.linalg.norm(a, axis=1, keepdims=True) / 2; a = a / np.maximum(half * 2, 1e-6); late = np.clip((t - .25) / .75, 0, 1)[:, None]; out = []
    short = np.clip((EY + .010 - tip[1]) / .05, 0, 1) * .75 * np.clip(1 - abs(tip[0]) / .035, 0, 1)   # nothing hangs over the nose
    for k, (side, long, w) in enumerate(((-1, .80, .46), (0, 1., .50), (1, .88, .40))):
        q = c[0] + (c - c[0]) * (1 - (1 - long * (1 - short * .45)) * late); q = q + a * half * side * (.50 + .10 * late) + np.array([side * .005, 0, .0012 * (k - 1)]) * late; out.append(q[:, None] + (R - c[:, None]) * ((w + .54 * (1 - np.clip(t / .25, 0, 1))) * (1 - .92 * late[:, 0] ** 3))[:, None, None])
    return out
def lift(up, away, back=0.):
    """Points the ends of the locks up and out, and lets the locks at the back grow longer. The fringe stays where the face needs it."""
    def f(R, t):
        c = R.mean(1); o = c - (crown + [0, .01, 0]); o /= np.linalg.norm(o, axis=1, keepdims=True); k = (t ** 1.6)[:, None]; behind = np.clip((crown[2] + .03 - c[-1, 2]) / .05, 0, 1); front = np.clip((c[-1, 2] - crown[2] - .02) / .05, 0, 1)
        c2 = c + (o * [away, 0, away] + np.array([0, up, -.012])) * k * (1 - .85 * front) + np.array([0, -back, -.01]) * k * behind; return R + (c2 - c)[:, None]
    return f
ears = lambda Q: Q[:, 1].max() > top_y + .012 and abs(Q[:, 0]).max() > .045   # a costume, not hair
quiff = lambda Q: Q[:, 1].max() > top_y + .020   # one stray lock that stands up like an aerial
VROID = {'tousled': ('HairSample_Male', ['HAIR'], 9, None, quiff), 'swept': ('Sakurada_Fumiriya', ['HAIR_01'], 11), 'spike': ('Sakurada_Fumiriya', ['HAIR_01'], 11, lift(.034, .022)), 'wild': ('HairSample_Male', ['HAIR'], 9, lift(-.004, .014, .10), quiff), 'long': ('Sendagaya_Shino', ['HAIR_01'], 12), 'bob': ('Vita', ['HAIR_01', 'HAIR_02'], 9), 'ponytail': ('HairSample_Female', ['HAIR_01'], 12, None, ears)}
prox |= {f'hair/{h}': locks(*VROID[h]) if h in VROID else clumps(style(h)) for h in STYLES}
need = {p[0] for fs in parts.values() for f in fs for p in f if p[0] < N} | {i for l, _ in extra for i in l} | {i for ids in joint_ids for i in ids} | set(ground) | {v for g in ('joint-l-eye', 'joint-mouth') for f in groups[g] for v, _ in f} | {chin, LIPS, NOSTRIL}
for p in prox.values():
    need |= {i for r in p['rows'] for i in r[0]} | {i for s in p['scale'] if s for i in s[:2]}
src = np.array(sorted(need)); at = {v: i for i, v in enumerate(src)} | {N + k: len(need) + k for k in range(len(extra))}
# Smooth normals need the neighbours, hidden or not: the app makes them from these faces alone, which is close enough at a hem.

SHAPES = {}
for s, n in (('f', 'female'), ('m', 'male')):
    u = lambda a, b: target(f'macrodetails/universal-{n}-young-{a}muscle-{b}weight')
    avg = u('average', 'average')
    SHAPES[f'{s}'] = avg
    for k, a, b in (('thin', 'average', 'min'), ('heavy', 'average', 'max'), ('soft', 'min', 'average'), ('strong', 'max', 'average'), ('strongheavy', 'max', 'max'), ('strongthin', 'max', 'min'), ('softheavy', 'min', 'max'), ('softthin', 'min', 'min')): SHAPES[f'{s}-{k}'] = u(a, b) - avg
    for k in ('caucasian', 'african', 'asian'): SHAPES[f'{s}-face-{dict(caucasian="a", african="b", asian="c")[k]}'] = target(f'macrodetails/{k}-{n}-young')
    for k in ('min', 'max'): SHAPES[f'{s}-{dict(min="short", max="tall")[k]}'] = target(f'macrodetails/height/{n}-young-averagemuscle-averageweight-{k}height')
    SHAPES[f'{s}-ideal'] = target(f'macrodetails/proportions/{n}-young-averagemuscle-averageweight-idealproportions')
pair = lambda name, *files: SHAPES.__setitem__(name, sum(target(f) for f in files))
for h in ('oval', 'round', 'square', 'rectangular', 'triangular', 'invertedtriangular', 'diamond'): pair(f'head-{h}', f'head/head-{h}')
for name, stem, lo, hi in (('face-full', 'head/head-fat', 'decr', 'incr'), ('nose-wide', 'nose/nose-scale-horiz', 'decr', 'incr'), ('nose-long', 'nose/nose-scale-vert', 'decr', 'incr'), ('nose-bridge', 'nose/nose-width1', 'decr', 'incr'), ('nose-tip', 'nose/nose-point', 'down', 'up'), ('nose-hump', 'nose/nose-hump', 'decr', 'incr'),
        ('mouth-wide', 'mouth/mouth-scale-horiz', 'decr', 'incr'), ('mouth-corners', 'mouth/mouth-angles', 'down', 'up'), ('jaw-wide', 'chin/chin-width', 'decr', 'incr'), ('chin-long', 'chin/chin-height', 'decr', 'incr'), ('chin-out', 'chin/chin-prominent', 'decr', 'incr'), ('brow-angle', 'eyebrows/eyebrows-angle', 'down', 'up'), ('brow-height', 'eyebrows/eyebrows-trans', 'down', 'up'),
        ('shoulders', 'measure/measure-shoulder-dist', 'decr', 'incr'), ('waist', 'measure/measure-waist-circ', 'decr', 'incr'), ('hips', 'measure/measure-hips-circ', 'decr', 'incr'), ('arms', 'measure/measure-upperarm-circ', 'decr', 'incr'), ('thighs', 'measure/measure-thigh-circ', 'decr', 'incr'), ('calves', 'measure/measure-calf-circ', 'decr', 'incr'), ('neck', 'measure/measure-neck-circ', 'decr', 'incr'), ('bust', 'measure/measure-bust-circ', 'decr', 'incr'), ('taper', 'torso/torso-vshape', 'decr', 'incr')):
    pair(f'{name}-', f'{stem}-{lo}'); pair(f'{name}+', f'{stem}-{hi}')
for d in ('-', '+'):
    w = {'-': 'decr', '+': 'incr'}[d]
    pair(f'lips{d}', f'mouth/mouth-lowerlip-volume-{w}', f'mouth/mouth-upperlip-volume-{w}'); pair(f'cheekbones{d}', f'cheek/l-cheek-bones-{w}', f'cheek/r-cheek-bones-{w}')
    pair(f'eyes-size{d}', f'eyes/l-eye-scale-{w}', f'eyes/r-eye-scale-{w}'); pair(f'eyes-open{d}', f'eyes/l-eye-height2-{w}', f'eyes/r-eye-height2-{w}')
    o = {'-': 'in', '+': 'out'}[d]; pair(f'eyes-apart{d}', f'eyes/l-eye-trans-{o}', f'eyes/r-eye-trans-{o}')
    o = {'-': 'down', '+': 'up'}[d]; pair(f'eyes-tilt{d}', f'eyes/l-eye-corner1-{o}', f'eyes/r-eye-corner1-{o}')
pair('eyes-fold+', 'eyes/l-eye-epicanthus-in', 'eyes/r-eye-epicanthus-in'); pair('lats+', 'torso/torso-muscle-dorsi-incr'); pair('chest+', 'torso/torso-muscle-pectoral-incr')

# ---------- write ----------
blob, head = bytearray(), {'bones': [[n, names.index(p) if p else -1] for n, _, p in KEEP], 'tips': ['headTop', 'toeTipL', 'toeTipR', 'fingerTipL', 'fingerTipR', 'ground', 'eye', 'lip', 'chin', 'nose'], 'muscles': MUSCLES, 'data': {}}
def put(name, a, **more):
    while len(blob) % 4: blob.append(0)
    head['data'][name] = [a.dtype.name, len(blob), int(a.size)] + ([more] if more else []); blob.extend(a.tobytes())
put('base', base[src].astype('f4'))
sizes = {}
for k, d in SHAPES.items():
    d = d[src]; hit = np.where(np.abs(d).max(1) > 6e-5)[0]
    if not len(hit): print('empty', k); continue
    m = np.abs(d).max(); lim, ty = (32767, 'i2') if m > .02 else (127, 'i1')
    put(f's:{k}', np.round(d[hit] / m * lim).astype(ty), k=float(m / lim)); sizes[k] = len(hit)
    # runs of neighbours: start, length
    r = np.split(hit, np.where(np.diff(hit) != 1)[0] + 1); put(f'r:{k}', np.array([[q[0], len(q)] for q in r], 'u2'))
wj = [np.array([at[i] for i in ids], 'u2') for ids in joint_ids] + [np.array([at[i] for i in sorted(set(ground))], 'u2')]
put('extra.n', np.array([len(l) for l, _ in extra], 'u1')); put('extra.i', np.array([at[i] for l, _ in extra for i in l], 'u2')); put('extra.w', np.concatenate([w for _, w in extra]).astype('f4'))
wj += [np.array([at[i] for i in sorted({v for f in groups[g] for v, _ in f})], 'u2') for g in ('joint-l-eye',)] + [np.array([at[i]], 'u2') for i in (LIPS, chin, NOSTRIL)]
put('joints', np.concatenate(wj)); put('jointn', np.array([len(w) for w in wj], 'u2'))
o4 = np.argsort(-wt_all, 1)[:, :4]; w4 = np.take_along_axis(wt_all, o4, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
w8 = np.round(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)   # exactly 255, or the point slides towards the floor by up to 6 mm
def write_part(name, faces, uvs):
    seen, vi, uv, tri = {}, [], [], []
    for f in faces:
        ids = []
        for p in f:
            if p not in seen: seen[p] = len(vi); vi.append(p[0]); uv.append(uvs[p[1]])
            ids.append(seen[p])
        tri += [ids[0], ids[1], ids[2]] + ([ids[0], ids[2], ids[3]] if len(ids) == 4 else [])
    put(f'{name}.uv', np.round(np.clip(np.array(uv), 0, 1) * 65535).astype('u2')); put(f'{name}.tri', np.array(tri, 'u2')); return np.array(vi)
for name, faces in parts.items():
    vi = write_part(name, faces, VT)
    put(f'{name}.src', np.array([at[i] for i in vi], 'u2')); put(f'{name}.bone', o4[vi].astype('u1')); put(f'{name}.weight', w8[vi].astype('u1'))
    put(f'{name}.zone', zone_all[vi].astype('u1')); put(f'{name}.zk', np.round(zk_all[vi] * 255).astype('u1')); put(f'{name}.edge', np.round(np.clip(edge_all[vi] / .04, -1, 1) * 127).astype('i1') if name == 'top' else np.full(len(vi), 127, 'i1')); put(f'{name}.mark', np.round(mark_all[vi] * 255).astype('u1')); print(name, len(vi), len(faces) * 2)
def write_proxy(name, p):
    vi = write_part(name, p['F'], p['T'])
    put(f'{name}.ref', np.array([[at[i] for i in p['rows'][v][0]] for v in vi], 'u2')); put(f'{name}.bary', np.array([p['rows'][v][1] for v in vi], 'f4')); put(f'{name}.off', np.array([p['rows'][v][2] for v in vi], 'f4'))
    head['data'][f'{name}.uv'].append({'scale': [[at[s[0]], at[s[1]], s[2] * S] if s else [0, 0, 0] for s in p['scale']]}); print(name, len(vi))
np.savez(CACHE, **known)
def save(file):
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(f'{OUT}/{file}', 'wb').write(np.array([len(h)], 'u4').tobytes() + h + bytes(blob)); print(file, len(h) + len(blob))
save('body.bin')
for name in prox:
    if name.startswith('hair/'):
        blob, head = bytearray(), {'data': {}}; write_proxy('hair', prox[name]); save(f'hair-{name[5:]}.bin')
