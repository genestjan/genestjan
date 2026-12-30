"""Packs MakeHuman's CC0 body, shapes, skeleton, hair, brows, lashes, eyes and skins for the app.

    python pack.py <makehuman data folder> <looks folder> <out folder>

Everything read here is CC0 (MakeHuman community assets). Lengths become metres, Y up, facing +Z.
The body under the clothes is left out: the app never shows an undressed body, so those faces are not shipped.
"""
import json, os, sys
import numpy as np
from PIL import Image

MH, LOOKS, OUT = sys.argv[1:4]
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
    return min(neck, arm)
edge = np.array([edge_top(p) for p in ref])
cover = set('hips spine1 spine2 chest thighL thighR shinL shinR clavL clavR'.split())
hidden = np.array([bone[i] in cover and y[i] > ankle + .035 and (y[i] < waist or edge[i] > .028) for i in range(N)])
body = [f for f in groups['body'] if not all(hidden[p[0]] for p in f)]
tights = groups['helper-tights']
mid = lambda f: np.mean([ref[p[0]] for p in f], 0)
leg = lambda f: any(bone[p[0]] in ('thighL', 'thighR', 'shinL', 'shinR', 'hips', 'spine1') for p in f)
pants = [f for f in tights if leg(f) and ankle - .005 < mid(f)[1] < waist + .02]
top = [f for f in tights if waist - .075 < mid(f)[1] and max(edge[p[0]] for p in f) > -.004 and not any(bone[p[0]][:4] in ('fore', 'twis', 'hand', 'head') for p in f)]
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

# ---------- hair, brows, lashes, eyes: fitted to the mesh, so they follow any face ----------
def proxy(folder, bone_name='head'):
    P, T, F = [], [], []
    for l in open(f'{folder}/mesh.obj'):
        p = l.split()
        if l.startswith('v '): P.append([float(x) for x in p[1:4]])
        elif l.startswith('vt '): T.append([float(x) for x in p[1:3]])
        elif l.startswith('f '): F.append([tuple(int(x) - 1 for x in q.split('/')[:2]) for q in p[1:]])
    scale, rows, on = [None] * 3, [], False
    for l in open(f'{folder}/fit.mhclo'):
        p = l.split()
        if not p or p[0][0] == '#': continue
        for k, a in enumerate('xyz'):
            if p[0] == f'{a}_scale': scale[k] = (int(p[1]), int(p[2]), float(p[3]))
        if p[0] in ('verts',): on = True; continue
        if on:
            if len(p) == 9: rows.append(([int(x) for x in p[:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
            elif len(p) == 1 and p[0].isdigit(): rows.append(([int(p[0])] * 3, [1, 0, 0], [0, 0, 0]))
            elif p[0] in ('weights', 'delete_verts'): on = False
    assert len(rows) == len(P), (folder, len(rows), len(P))
    return dict(T=np.array(T), F=F, scale=scale, rows=rows)

# ---------- one list of source points: everything the app has to move when a shape changes ----------
parts = {'body': body, 'pants': pants, 'top': top}
prox = {f'hair/{h}': proxy(f'{LOOKS}/hair/{h}') for h in ('short02', 'short04', 'ponytail01', 'bob01', 'bob02', 'long01', 'braid01', 'afro01')}

# ---------- drawn hair: tapered locks grown from the scalp ----------
rng = np.random.default_rng(7); crown = jr[names.index('head')] * .52 + jr[len(names)] * .48; top_y = jr[len(names)][1]
def scalp(p):
    d = p - crown; az = np.degrees(np.arctan2(abs(d[0]), d[2]))  # 0 is the face, 180 the back
    return p[1] > np.interp(az, [0, 28, 48, 62, 78, 100, 130, 180], [top_y - .055, top_y - .058, top_y - .075, top_y - .105, top_y - .128, top_y - .118, top_y - .165, top_y - .185])
heads = [i for i in range(13380) if bone[i] == 'head' and scalp(ref[i])]
hf = [f for f in groups['body'] if all(p[0] in set(heads) for p in f)] if False else None
hs = set(heads); cap = [f for f in groups['body'] if all(p[0] in hs for p in f)]
def locks(count, flow, length, width, bend, seed=7, sides=3, seg=6, spread=.35):
    """flow(p, n) gives the way a lock starts; bend pulls it over its length."""
    rng = np.random.default_rng(seed); pool = np.array(heads); picks = []
    order = rng.permutation(len(pool)); gap = np.sqrt(.052 / count)
    for i in pool[order]:
        if all(np.linalg.norm(ref[i] - ref[j]) > gap for j in picks): picks.append(i)
        if len(picks) >= count: break
    P, T, F, rows = [], [], [], []
    for i in picks:
        p, n = ref[i], nr[i]; d = flow(p, n) + rng.normal(0, spread * .25, 3); d /= np.linalg.norm(d); L = length(p) * rng.uniform(.8, 1.2); w = width * rng.uniform(.75, 1.25); at0 = p - n * .006; side = np.cross(d, n); side /= np.linalg.norm(side) + 1e-9; base_i = len(P); q = at0.copy()
        for k in range(seg + 1):
            t = k / seg; r = w * (1 - t) ** .75 * (.7 + .6 * np.sin(min(1, t * 2.2 + .25) * np.pi * .5)) * .5; up = np.cross(side, d); up /= np.linalg.norm(up)
            for m in range(sides): a = 2 * np.pi * m / sides + np.pi / 2; P.append(q + side * np.cos(a) * r + up * np.sin(a) * r * .45); T.append([m / sides, 1 - t]); rows.append(([i] * 3, [1, 0, 0], list((P[-1] - p) / S)))
            d = d + bend(p, t) / seg; d /= np.linalg.norm(d); side -= d * (side @ d); side /= np.linalg.norm(side); q = q + d * L / seg
            # stay outside the skull
            c = q - crown; r0 = np.linalg.norm(c / np.array([.078, .112, .098]))
            if r0 < 1.04: q = crown + c * 1.04 / r0
        for k in range(seg):
            for m in range(sides): a, b = base_i + k * sides + m, base_i + k * sides + (m + 1) % sides; F.append([(a, a), (b, b), (b + sides, b + sides), (a + sides, a + sides)])
    off = len(P); seen = {}
    for f in cap:
        ids = []
        for v, _ in f:
            if v not in seen: seen[v] = off + len(seen); rows.append(([v] * 3, [1, 0, 0], list(nr[v] * .004 / S))); T.append([.5, .5])
            ids.append((seen[v], seen[v]))
        F.append(ids)
    return dict(T=np.array(T), F=F, scale=[None] * 3, rows=rows)
A = lambda *a: np.array(a, float)
front = lambda p: np.clip((p[2] - crown[2]) / .09, -1, 1)
sx = lambda p: np.sign(p[0] - .012)
low = lambda p: np.clip((top_y - p[1]) / .14, 0, 1)
prox |= {
    'hair/spike': locks(125, lambda p, n: n * 1.0 + A(0, .75, -.35), lambda p: .085 + .03 * (1 - low(p)), .034, lambda p, t: A(0, .1, -.9), seed=3),
    'hair/fringe': locks(105, lambda p, n: n * .42 + A(sx(p) * .55, .12 - .3 * low(p), .55 * front(p)), lambda p: .085 + .035 * max(0, front(p)), .046, lambda p, t: A(sx(p) * .15, -1.5, .1 * front(p)), seed=5),
    'hair/swept': locks(130, lambda p, n: n * .7 + A(.9, .55, -.1), lambda p: .1, .034, lambda p, t: A(.5, -1.1, -.7), seed=11),
    'hair/wild': locks(140, lambda p, n: n * 1.0 + A(0, .1, -.3), lambda p: .15 + .07 * low(p), .04, lambda p, t: A(0, -1.5, -.5), seed=9, seg=7),
    'hair/flow': locks(115, lambda p, n: n * .35 + A(sx(p) * .5, .05 - .5 * low(p), .3 * front(p)), lambda p: .16 + .2 * (1 - max(0, front(p))), .05, lambda p, t: A(sx(p) * .05, -2.2, -.15), seed=13, seg=9),
}
prox |= {f'brows/{h}': proxy(f'{LOOKS}/eyebrows/{h}') for h in ('eyebrow001', 'eyebrow010')} | {'lashes': proxy(f'{LOOKS}/eyelashes/eyelashes02'), 'eyes': proxy(f'{LOOKS}/eyes/low-poly')}
need = {p[0] for fs in parts.values() for f in fs for p in f} | {i for ids in joint_ids for i in ids} | set(ground)
for p in prox.values():
    need |= {i for r in p['rows'] for i in r[0]} | {i for s in p['scale'] if s for i in s[:2]}
src = np.array(sorted(need)); at = {v: i for i, v in enumerate(src)}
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
blob, head = bytearray(), {'bones': [[n, names.index(p) if p else -1] for n, _, p in KEEP], 'tips': ['headTop', 'toeTipL', 'toeTipR', 'fingerTipL', 'fingerTipR', 'ground'], 'muscles': MUSCLES, 'data': {}}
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
put('joints', np.concatenate(wj)); put('jointn', np.array([len(w) for w in wj], 'u2'))
o4 = np.argsort(-wt, 1)[:, :4]; w4 = np.take_along_axis(wt, o4, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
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
    put(f'{name}.src', np.array([at[i] for i in vi], 'u2')); put(f'{name}.bone', o4[vi].astype('u1')); put(f'{name}.weight', np.round(w4[vi] * 255).astype('u1'))
    put(f'{name}.zone', zone[vi].astype('u1')); put(f'{name}.zk', np.round(zk[vi] * 255).astype('u1')); put(f'{name}.edge', np.round(np.clip(edge[vi] / .04, -1, 1) * 127).astype('i1') if name == 'top' else np.full(len(vi), 127, 'i1')); put(f'{name}.mark', np.round(mark[vi] * 255).astype('u1')); print(name, len(vi), len(faces) * 2)
def write_proxy(name, p):
    vi = write_part(name, p['F'], p['T'])
    put(f'{name}.ref', np.array([[at[i] for i in p['rows'][v][0]] for v in vi], 'u2')); put(f'{name}.bary', np.array([p['rows'][v][1] for v in vi], 'f4')); put(f'{name}.off', np.array([p['rows'][v][2] for v in vi], 'f4'))
    head['data'][f'{name}.uv'].append({'scale': [[at[s[0]], at[s[1]], s[2] * S] if s else [0, 0, 0] for s in p['scale']]}); print(name, len(vi))
for name in ('lashes', 'eyes', 'brows/eyebrow001', 'brows/eyebrow010'): write_proxy(name, prox[name])
np.savez(CACHE, **known)
def save(file):
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(f'{OUT}/{file}', 'wb').write(np.array([len(h)], 'u4').tobytes() + h + bytes(blob)); print(file, len(h) + len(blob))
save('body.bin')
for name in prox:
    if name.startswith('hair/'):
        blob, head = bytearray(), {'data': {}}; write_proxy('hair', prox[name]); save(f'hair-{name[5:]}.bin')

# ---------- pictures ----------
def webp(im, file, q=82): im.save(f'{OUT}/{file}.webp', quality=q, method=6); print(file, im.size, os.path.getsize(f'{OUT}/{file}.webp'))
used = np.zeros((1024, 1024), bool)
from PIL import ImageDraw
mask = Image.new('L', (1024, 1024)); dr = ImageDraw.Draw(mask)
for f in body: dr.polygon([(VT[p[1]][0] * 1024, (1 - VT[p[1]][1]) * 1024) for p in f], fill=255, outline=255)
from PIL import ImageFilter
mask = np.array(mask.filter(ImageFilter.MaxFilter(9))) > 0
for s, n in (('m', 'male'), ('f', 'female')):
    a = np.asarray(Image.open(f'{LOOKS}/skins/young_caucasian_{n}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    mean = np.median(a[mask], 0); a = np.clip(a / mean * .72, 0, 1); a[~mask] = .72  # detail only: the app multiplies the chosen skin colour back in
    webp(Image.fromarray((a * 255).astype(np.uint8)), f'skin-{s}')
for h in ('short02', 'short04', 'ponytail01', 'bob01', 'bob02', 'long01', 'braid01', 'afro01'):
    a = np.asarray(Image.open(f'{LOOKS}/hair/{h}/image.png').convert('RGBA').resize((512, 512), Image.LANCZOS)).astype(float) / 255
    l = a[..., :3].mean(-1); m = l[a[..., 3] > .5].mean(); l = np.clip(l / m * .5, 0, 1); webp(Image.fromarray((np.dstack([l, l, l, a[..., 3]]) * 255).astype(np.uint8)), f'hair-{h}')
for k, d in (('eyebrow001', 'eyebrows/eyebrow001'), ('eyebrow010', 'eyebrows/eyebrow010'), ('lashes', 'eyelashes/eyelashes02')):
    im = Image.open(f'{LOOKS}/{d}/image.png').convert('RGBA').resize((256, 256), Image.LANCZOS); webp(im, k)
webp(Image.open(f'{LOOKS}/eyes/grey.png').convert('RGB').resize((256, 256), Image.LANCZOS), 'eye')
