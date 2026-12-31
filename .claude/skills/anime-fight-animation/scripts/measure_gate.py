"""Runs the gate's joint checks over the recorded moves, so a pass mark never fails a real fighter.
usage: python3 -I measure_gate.py <folder with Male2_*.bvh>   (needs numpy)"""
import sys, re, glob, os, numpy as np
CLIPS = '''jab E1_JabLeft 29 35 l|cross E3_CrossLeft 17 24 l|cross-flat E4_CrossRight 14 21 r|lead-hook E6_HookRight 21 33 r|rear-hook E5_HookLeft 16 29 l|lead-upper E8_UppercutRight 7 18 r
rear-upper E7_UppercutLeft 14 26 l|body-jab E16_BodyJabLeft 15 22 l|body-cross E14_BodyCrossRight 23 30 r|lead-body-hook E10_BodyHookRight 10 22 r|rear-body-hook E9_BodyHookLeft 22 35 l
slip-1 E19_DodgeLeft 15 34 -|slip-2 E20_DodgeRight 15 34 -|duck-1 E21_DuckLeft 22 35 -|duck-2 E22_DuckRight 10 22 -|block E17_BlockMiddleHigh 8 18 -
front-kick G2_FrontKick 6 22 rk|side-kick G1_SidekickLeadingLeft 15 33 lk|round-body G15_RoundhouseBodyRight 2 19 rk|round-head G9_RoundhouseRightT2 10 26 rk|round-lead G10_RoundhouseLeadingLeft 8 24 lk|back-kick G5_BackKick 3 27 rk|spin-back G4_SpinningBackKick 10 37 lk'''
def rot(ax, d):
    a = np.radians(d); c, s = np.cos(a), np.sin(a)
    return np.array({'X': [[1,0,0],[0,c,-s],[0,s,c]], 'Y': [[c,0,s],[0,1,0],[-s,0,c]], 'Z': [[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def bvh(path):
    J, st, cur = [], [], None; L = open(path).read().split('\n'); i = 0
    while 'MOTION' not in L[i]:
        t = L[i].split()
        if t and t[0] in ('ROOT', 'JOINT', 'End'): cur = dict(n=t[1] if t[0] != 'End' else J[st[-1]]['n'] + '_end', p=st[-1] if st else -1, ch=[]); J.append(cur); k = len(J) - 1
        elif t and t[0] == '{': st.append(k)
        elif t and t[0] == '}': st.pop()
        elif t and t[0] == 'OFFSET': cur['o'] = np.array([float(x) for x in t[1:4]])
        elif t and t[0] == 'CHANNELS': cur['ch'] = t[2:]
        i += 1
    F = [[float(x) for x in l.split()] for l in L[i + 3:] if l.strip()]; P, R = [], []
    for f in F:
        c = 0; W, Q = [], []
        for j in J:
            o, r = j['o'].copy(), np.eye(3)
            for ch in j['ch']:
                if 'pos' in ch: o['XYZ'.index(ch[0])] = f[c]
                else: r = r @ rot(ch[0], f[c])
                c += 1
            if j['p'] < 0: W.append(o); Q.append(r)
            else: W.append(W[j['p']] + Q[j['p']] @ o); Q.append(Q[j['p']] @ r)
        P.append(W); R.append(Q)
    return [j['n'] for j in J], np.array(P), np.array(R)
def ang(a, b, c): u, v = a - b, c - b; return np.degrees(np.arccos(np.clip(u @ v / np.linalg.norm(u) / np.linalg.norm(v), -1, 1)))
def yaw(v): return np.degrees(np.arctan2(v[0], v[2]))
def wrap(a): return (a + 180) % 360 - 180
def hull_gap(p, pts):
    """How far a point on the floor lies outside the feet, in cm. 0 = over the feet."""
    pts = sorted(map(tuple, pts)); half = lambda s: [h := [], [([h.pop() for _ in iter(lambda: len(h) > 1 and (h[-1][0]-h[-2][0])*(q[1]-h[-2][1]) - (h[-1][1]-h[-2][1])*(q[0]-h[-2][0]) <= 0, False)], h.append(q)) for q in s]][0]
    H = half(pts)[:-1] + half(pts[::-1])[:-1]; best, inside = 1e9, True
    for a, b in zip(H, H[1:] + H[:1]):
        a, b = np.array(a), np.array(b); e = b - a; s = np.clip((p - a) @ e / max(e @ e, 1e-9), 0, 1); best = min(best, np.linalg.norm(p - a - s * e)); inside &= e[0]*(p-a)[1] - e[1]*(p-a)[0] >= 0
    return 0.0 if inside else best
MASS = [('Hips','Spine1',.43),('Head','Head_end',.08)] + [(s+a, s+b, w) for s in ('Left','Right') for a, b, w in (('Arm','ForeArm',.028),('ForeArm','Hand',.022),('UpLeg','Leg',.1),('Leg','Foot',.0465),('Foot','ToeBase_end',.0145),('Shoulder','Arm',.034))]
def report(folder):
    print('all in cm and degrees, scaled to a man of 175 cm. idle fist = middle of the fist below the chin, minus = above (and its distance from the chin). guard > contact')
    for row in CLIPS.replace('\n', '|').split('|'):
        name, clip, a, b, limb = row.split(); a, b = int(a), int(b)
        n, P, _ = bvh(glob.glob(os.path.join(folder, '**', f'Male2_{clip}.bvh'), recursive=True)[0]); I = {k: i for i, k in enumerate(n)}
        floor = min(P[:, I[s + 'ToeBase'], 1].min() for s in ('Left', 'Right')); tall = P[a, I['Head_end'], 1] - floor
        k = 168 / tall; P = (P - [0, floor, 0]) * k; g = lambda f, j: P[f, I[j]]
        chin = lambda f: g(f, 'Head_end')[1] - 22; S = ('Left', 'Right'); mid = lambda f, s: g(f, s+'Hand') + 7*(g(f, s+'Hand_end')-g(f, s+'Hand'))/np.linalg.norm(g(f, s+'Hand_end')-g(f, s+'Hand')); jaw = lambda f: g(f, 'Head_end') - 22*(g(f, 'Head_end')-g(f, 'Head'))/np.linalg.norm(g(f, 'Head_end')-g(f, 'Head')); hit = {'l': 'Left', 'r': 'Right'}.get(limb[0])
        idle = [s for s in S if 'k' in limb or s != hit] if hit else list(S)
        fist = ' '.join(f"{s[0]} {chin(a)-mid(a,s)[1]:.0f}>{chin(b)-mid(b,s)[1]:.0f} ({np.linalg.norm(mid(a,s)-jaw(a)):.0f}>{np.linalg.norm(mid(b,s)-jaw(b)):.0f})" for s in idle)
        turn = [abs(wrap(yaw(np.cross(g(b,'Left'+j)-g(b,'Right'+j),[0,1,0])) - yaw(np.cross(g(a,'Left'+j)-g(a,'Right'+j),[0,1,0])))) for j in ('UpLeg', 'Arm')]
        feet = []
        for s in S:
            if 'k' in limb and s == hit: continue
            ball = np.linalg.norm((g(b, s+'ToeBase') - g(a, s+'ToeBase'))[[0, 2]]); heel = g(b, s+'Foot')[1] - g(a, s+'Foot')[1]; piv = wrap(yaw(g(b, s+'ToeBase')-g(b, s+'Foot')) - yaw(g(a, s+'ToeBase')-g(a, s+'Foot')))
            feet.append(f"{s[0]} ball {ball:.0f} heel {heel:+.0f} turn {piv:+.0f}")
        knee = []
        for f in (a, b):
            for s in S:
                if 'k' in limb and s == hit: continue
                h, kn, an, to = (g(f, s+j) for j in ('UpLeg', 'Leg', 'Foot', 'ToeBase')); fwd = kn - (h + an) / 2
                if ang(h, kn, an) < 155 and to[1] < 6 and an[1] < 16: knee.append(abs(wrap(yaw(fwd) - yaw(to - an))))
        wr = [180 - ang(g(f, s+'ForeArm'), g(f, s+'Hand'), g(f, s+'Hand_end')) for f in (a, b) for s in S]
        fold = [180 - ang(g(f, s+'Arm'), g(f, s+'ForeArm'), g(f, s+'Hand')) for f in (a, b) for s in S]
        bal = []
        for f in (a, b):
            c = sum(w * (g(f, x) + g(f, y)) / 2 for x, y, w in MASS) / sum(w for *_, w in MASS); pts = []
            for s in S:
                if g(f, s+'ToeBase')[1] > 12: continue
                an, to = g(f, s+'Foot'), g(f, s+'ToeBase_end'); d = (to - an) * [1, 0, 1]; d /= np.linalg.norm(d); w = np.array([d[2], 0, -d[0]]) * 4
                pts += [q[[0, 2]] for q in (an - d*5 + w, an - d*5 - w, to + w, to - w)]
            bal.append(hull_gap(c[[0, 2]], pts))
        print(f"{name:14s} idle fist {fist:32s} hips {turn[0]:3.0f} chest {turn[1]:3.0f} | {'; '.join(feet):58s} | knee off toes max {max(knee or [0]):3.0f} | elbow fold max {max(fold):3.0f} | wrist max {max(wr):3.0f} | off balance {bal[0]:.0f}>{bal[1]:.0f}")
if __name__ == '__main__': report(sys.argv[1])
