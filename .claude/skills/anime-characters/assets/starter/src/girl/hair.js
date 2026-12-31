// Builds her hair out of a hairstyle (hair/style.js): layers over each other, and in each layer single locks that can be chosen and changed one by one.
// What makes it hair is the outline, not the number of lines: few big calm shapes, each one bent and running out narrow, and between them only here and there a thin one.
import * as THREE from 'three/webgpu';
import { TAU, V, clamp, curve, lerp, merge, sheet, smooth } from './build.js';
import { stand } from './flesh.js';
import { BACKS, FREE, NETS } from './cloth.js';
import { rest, settle, wear } from './settle.js';
import { full, seedOf } from './style.js';
import { TUCKED, VESPER } from './who.js';
import { CROWN, crownLocks } from './vesper/crown.js';

// ---- the big shape all locks lie on. RX: half width of the skull, F and B: front and back, Q: the way over the crown down to MID
const RX = 0.825,
  F = 0.895,
  B = 0.97,
  MID = 0.06,
  TOP = 1.12,
  Q = 1.56,
  rad = Math.PI / 180;
const Xb = curve([
    [0.1, RX],
    [-0.5, 0.82],
    [-1.0, 0.83],
    [-1.5, 0.88],
    [-2.2, 0.96],
    [-3.0, 1.02],
    [-3.7, 1.11],
    [-4.3, 1.31],
    [-5.0, 1.49],
    [-6.2, 1.58],
  ]),
  Zb = curve([
    [0.1, -B],
    [-0.3, -0.985],
    [-0.8, -0.94],
    [-1.3, -0.96],
    [-2.0, -1.06],
    [-3.0, -1.13],
    [-3.7, -1.22],
    [-4.3, -1.32],
    [-5.0, -1.5],
    [-6.2, -1.62],
  ]) /* from the belt on it lies out over the petals, never under them */,
  Zr = curve([
    [0.1, 0],
    [-0.4, -0.04],
    [-0.9, -0.2],
    [-1.3, -0.5],
    [-1.7, -0.78],
    [-3.0, -0.84],
    [-6.2, -0.95],
  ]);
// phi: degrees round the head (0 front, 90 her left); s: the way down from the crown
export function lay(phi, s, off = 0) {
  const a = phi * rad /* straight from the crown down: a whorl there was tried and not liked */,
    si = Math.sin(a),
    co = Math.cos(a);
  let y,
    k,
    p,
    f = null;
  if (s < Q) {
    const t = (s / Q) * (Math.PI / 2);
    y = MID + (TOP + off - MID) * Math.cos(t);
    k = Math.sin(t);
  } else {
    y = MID - (s - Q);
    k = 1;
  }
  const m = smooth(0.12, -0.5, co); // the front and the back are two shapes; they pass into each other over the ears
  if (m < 1) {
    const fall = smooth(MID, -0.35, y),
      side = smooth(0.55, 0.85, Math.abs(si)),
      q = k * (1 - 0.045 * fall * (1 - side) - 0.1 * side * smooth(-0.25, -1.1, y));
    f = V((RX + off) * q * si, y, ((co > 0 ? F : B) + off) * q * co);
  }
  if (m > 0) {
    const c = Math.abs(Math.min(0, co));
    if (s < Q) p = V((RX + off) * k * si, y, -(B + off) * k * c ** lerp(1, 0.9, smooth(0.5, Q, s)));
    else {
      const r = Zr(y);
      p = V((Xb(y) + off) * si, y, r + (Zb(y) - off - r) * c ** 0.9);
    }
    p = f ? f.lerp(p, m) : p;
  } else p = f;
  p.z -= 0.12 * (1 - Math.min(1, k)) ** 1.5;
  return p;
}
const way = (y) => (y > MID ? (Math.acos(clamp((y - MID) / (TOP - MID), -1, 1)) / (Math.PI / 2)) * Q : Q + MID - y);
const heightAt = (s) => (s < Q ? MID + (TOP - MID) * Math.cos((s / Q) * (Math.PI / 2)) : MID - (s - Q));
// ---- Where the hair parts: round the ears, which come through it (only as far as the root of an ear is thick: a wide opening was a dark hole with an ear standing in it), and where the clover is tucked in. at: the angle; from: locks whose middle lies beyond this angle go behind the opening, the others in front; y: the height where it is widest; up, down: how far it runs; half: half its width in degrees.
// A lock is never cut or torn there: the whole of it is pushed together until its edge lies along the opening, as hair is when it is laid behind an ear.
export const PARTS = (TUCKED ? [] /* her hair falls over her ears */ : [1, -1]).map((s) => ({
  at: 101 * s,
  from: 105,
  y: -0.27,
  up: 0.4,
  down: 0.46,
  half: 2.2,
}));
// phi: a place across a lock with its middle at c and half the width w, at height y. It begins to give way long before the opening does, or it would step aside in one jump.
function parted(phi, c, w, y) {
  for (const g of PARTS) {
    const t = y > g.y ? (y - g.y) / g.up : (g.y - y) / g.down;
    if (t >= 1) continue;
    const k = (1 - t * t) ** 2 /* begins and ends without a corner: with one every lock beside an ear had a kink */,
      give = smooth(0, 0.62, k),
      sign = Math.sign(g.at),
      full = sign < 0 && c > 180 ? 360 : 0,
      a = (phi - full) * sign,
      m = (c - full) * sign,
      at = Math.abs(g.at),
      s = m >= g.from ? 1 : -1,
      edge = at + s * g.half * k,
      near = m - s * w;
    if ((edge - near) * s <= 0 || Math.abs(m - at) > 40) continue;
    const wide = Math.max(0.7 * w, (m + s * w - edge) * s),
      to = (v) => full + sign * lerp(v, edge + s * wide * (((v - near) * s) / (2 * w)), give);
    phi = to(a);
    c = to(m);
    w = lerp(w, wide / 2, give);
  }
  return phi;
}
// the light sees the big shape, tilted a little across the lock
const calm = (g, big, k) => {
  const p = g.attributes.position,
    n = g.attributes.normal,
    f = g.attributes.soft;
  for (let i = 0; i < p.count; i++) {
    const q = V(p.getX(i), p.getY(i), p.getZ(i)),
      c = big(q),
      own = V(n.getX(i), n.getY(i), n.getZ(i));
    if (own.dot(c) > 0) own.lerp(c, typeof k === 'function' ? k(q) : k).normalize();
    f.setXYZ(i, own.x, own.y, own.z);
  }
  return g;
};
const round = (q) => V(q.x / RX ** 2, Math.max(0, q.y - MID), q.z < 0 ? (q.z - Zr(q.y) * smooth(0, -1, q.y)) / 0.75 : q.z / 0.95).normalize();

// How the end of a lock is cut. It falls apart into `split` straight pieces of unequal breadth and length (step: how unequal), each cut off square with soft corners (round: 0 as scissors leave it, 1 a point); slant: the side that is longer.
// loop: the outline of the lock across, front and then back: { x: -1..1, own: its tongue, e: where in the tongue (-1..1), face }
function comb(o, seed) {
  const own = (k) => {
      const v = Math.sin((seed * 91.7 + k) * 78.233) * 43758.5453;
      return v - Math.floor(v);
    },
    n = Math.max(1, Math.round(o.split)),
    cuts = [-1];
  let sum = 0;
  const part = Array.from({ length: n }, (_, i) => 0.55 + 0.9 * own(i + 1));
  for (const p of part) sum += p;
  let x = -1;
  for (const p of part) cuts.push((x += (2 * p) / sum));
  cuts[n] = 1;
  const T = Array.from({ length: n }, (_, i) => ({
      a: cuts[i],
      b: cuts[i + 1],
      c: (cuts[i] + cuts[i + 1]) / 2,
      short: n > 1 ? o.step * ((i + (own(9) > 0.5 ? 1 : 0)) % 2 ? 0.55 + 0.45 * own(i + 20) : 0.35 * own(i + 20)) : 0,
    })),
    deep = 0.007 + o.round * 0.4,
    pow = lerp(7, 1.5, Math.sqrt(o.round));
  const E = n > 1 ? [-1, -0.93, -0.75, -0.4, 0, 0.4, 0.75, 0.93, 1] : [-1, -0.93, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.93, 1],
    half = T.flatMap((t) =>
      E.map((e) => ({ x: lerp(t.a, t.b, (e + 1) / 2), own: t, e, inner: (e < 0 ? t.a > -1 : t.b < 1) ? Math.abs(e) ** 3 * Math.sign(e) : 0 })),
    ),
    loop = [...half.map((q) => ({ ...q, face: true })), ...half.map((q) => ({ ...q, face: false })).reverse()];
  const drop = (q) => o.slant * q.x - q.own.short - deep * Math.min(1, (q.own.b - q.own.a) * 0.8) * Math.abs(q.e) ** pow;
  return {
    loop,
    drop,
    cut: (x) => {
      const own = T.find((t) => x <= t.b) || T[n - 1];
      return drop({ x, own, e: clamp((x - own.c) / ((own.b - own.a) / 2), -1, 1) });
    }, // open: how far the slit beside it stands open, 0..1; the crease begins higher up
    side: (q, open) => q.x - q.inner * open * o.gap, // a drawn line runs up from every slit; it goes to the shading as ink above 1
    fold: (q, open) => (Math.abs(q.e) === 1 && q.inner ? open : 0),
    dent: (q, open) => Math.abs(q.inner) * open,
  };
}
const back = (phi, s, o) => {
  const p = lay(phi, s, o);
  stand(p, p.y > -0.5 ? p.y : -0.5 - 1.7 * smooth(-0.5, -4.2, p.y));
  p.x *= 1 - 0.17 * smooth(-1.5, -2.7, p.y) + 0.09 * smooth(-3.9, -5.4, p.y);
  p.z -= 0.17 * smooth(-1.4, -2.2, p.y) * smooth(-4.4, -3.2, p.y) * smooth(0.3, 0.62, Math.abs(p.x));
  return p;
}; /* below her shoulders it gathers on her back, behind her arms and not between them and her side */ // it follows the lean of her trunk only slowly: hair hangs, it does not copy the bend of her neck
const ROW = NETS.back.cols / BACKS.length,
  chain = (phi) => clamp((phi - 100) / 16, 0, ROW - 1),
  along2 = (y, seg) => clamp((NETS.back.top - y) / seg, -0.5, NETS.back.segs); // every layer of the back has eleven chains of its own. at: the middle of a lock: it goes mostly as one, so the locks part in a turn
const onBack =
  (row, seg) =>
  (phi, y, at = phi) => [row * ROW + lerp(chain(phi), chain(at), 0.65), along2(y, seg)];

// shade and tip colour of a lock in one number (toon.js takes them apart): whole steps of 2 are the tip colour, the rest is the shade
const tint = (o) => 0.05 + 0.9 * clamp(o.depth) + 2 * Math.round(clamp(o.fade || 0) * 20);

// ---- a lock on the round of the head
// Ringlets: from a third of its way on a lock winds like a corkscrew, sideways and out from her at once. swell: how far, coil: how many times
const wound = (o, v, phase) => {
  if (!o.swell) return [0, 0];
  const a = (TAU * o.coil * (v - 0.3)) / 0.7 + phase,
    k = o.swell * smooth(0.28, 0.62, v) * lerp(1, 0.55, smooth(0.85, 1, v));
  return [k * Math.sin(a), k * 0.75 * (1 + Math.cos(a))];
};
const midOf = (o, seed) => (v) =>
  o.at + o.bend * v * v + o.wave * Math.sin(v * 4.4 + seed * TAU) * smooth(0.3, 0.9, v) + wound(o, v, seed * TAU)[0] * 58;
// A curl: over its last piece a lock runs along a circle. curl: how large that circle is, over 0 it turns away from her, under 0 toward her; roll: how far round it goes, in degrees. `end` stays the lowest place
const arcOf = (o, end) => {
  const R = Math.abs(o.curl || 0),
    g = Math.sign(o.curl || 0),
    A = (o.roll ?? 150) * rad,
    s0 = end - R;
  return {
    R,
    total: R ? s0 + R * A : end,
    s0,
    at: (s) => {
      if (!R || s <= s0) return null;
      const t = (s - s0) / R;
      return { along: Math.sin(t) * R, off: g * R * (1 - Math.cos(t)), c: Math.cos(t), s: g * Math.sin(t) };
    },
  };
};
const offOf =
  (o, seed = 0) =>
  (v) =>
    wound(o, v, seed * TAU)[1] + o.lift + o.puff * Math.sin(Math.PI * clamp((v - 0.25) / 0.85)) ** 1.2 + o.turn * smooth(0.72, 1, v);
function shell(o, { seed, layer, at, net, over = null, ink = 0.15 }) {
  const mid = midOf(o, seed),
    off = offOf(o, seed),
    C = comb(o, seed),
    M = C.loop.length,
    end = way(o.end),
    Q1 = arcOf(o, end),
    rows = Math.round(clamp(end * 17 + (o.swell ? 22 : 0) + (Q1.R ? (Q1.total - end) * 40 + 14 : 0), 24, 110)),
    start = at === back && o.lift < 0.02 ? 0.95 : 0.002;
  return calm(
    sheet(rows, M, (v, u) => {
      const q = C.loop[Math.round(u * M) % M],
        face = q.face,
        slit = smooth(at === lay ? 0.76 : 0.7, 1, v),
        x = C.side(q, slit),
        s1 = lerp(start, Q1.total + C.drop(q), v),
        r = Q1.at(s1),
        k = smooth(o.taper, 1, v),
        w = lerp(1, o.tip, k ** 1.25),
        open = smooth(0.02, 0.3, v);
      let s = r ? Q1.s0 + r.along : s1;
      const vault = o.bulge * smooth(0, 1.4, s1) * (1 - Math.abs(x) ** 2.4) * lerp(1, 0.6, k) - C.dent(q, smooth(0.3, 0.9, v)) * o.thick * 0.55,
        phi = parted(mid(v) + x * o.wide * w, mid(v), o.wide * w, heightAt(s)),
        skin = off(v) * smooth(0, 1.2, s),
        thick = v === 1 ? vault * 0.5 - o.thick * 0.15 : face ? vault : -vault * 0.2 - o.thick * open * (1 - (at === back ? 0.62 : 0.3) * k) - 0.004;
      if (r) s -= r.s * thick;
      const h = MID - (s - Q),
        d = r ? skin + r.off + thick * r.c : skin + thick,
        p = at(phi, s, d);
      p.aux = [x, v, seed, layer];
      p.net = net(phi, s < Q ? 1 : h, v, mid(v));
      p.free = over ? over(phi) : tint(o);
      p.ink = smooth(0.02, 0.35, v) * lerp(ink, 1, smooth(o.taper - 0.15, o.taper + 0.2, v)) + C.fold(q, smooth(0.35, 0.7, v));
      return p;
    }),
    round,
    0.66,
  );
}

// ---- a lock that leaves the head. guide: the way its middle takes, { at(d) -> place, outward, along }, d from where it leaves
const LEAVE = NETS.fall.top,
  S0 = way(LEAVE),
  beside = (p) => V(p.x * 0.9, 0, p.z + 0.35);
// n x t points to smaller angles on neither side: turned so that `a` runs the same way as the angle
const SIDE = 1;
function guide(points) {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'),
    length = c.getLength();
  return {
    length,
    at(d) {
      const u = clamp(d / length),
        p = c.getPointAt(u),
        t = c.getTangentAt(u);
      if (d < 0) p.addScaledVector(t, d);
      if (d > length) p.addScaledVector(t, d - length);
      const n = beside(p);
      n.addScaledVector(t, -n.dot(t)).normalize();
      return { p, n, t, on: 0 };
    },
  };
}
// the same curl on a lock that hangs: at the end of its way it goes on round a circle
function curled(G0, o) {
  const s = Math.sign(o.at) || 1,
    G = !o.swell
      ? G0
      : {
          length: G0.length,
          at(d) {
            const m = G0.at(d),
              [x, y] = wound(o, clamp(d / G0.length), Math.abs(o.at) * 0.35),
              e = V().crossVectors(m.n, m.t).normalize();
            m.p.addScaledVector(e, x * s).addScaledVector(m.n, y);
            return m;
          },
        };
  const Q1 = arcOf(o, G.length);
  if (!Q1.R) return G;
  const e = G.at(Q1.s0);
  return {
    length: Q1.total,
    at(d) {
      const r = Q1.at(d);
      if (!r) return G.at(d);
      return {
        p: e.p.clone().addScaledVector(e.t, r.along).addScaledVector(e.n, r.off),
        t: e.t.clone().multiplyScalar(r.c).addScaledVector(e.n, r.s),
        n: e.n.clone().multiplyScalar(r.c).addScaledVector(e.t, -r.s),
        on: 0,
      };
    },
  };
}
function wayOf(kind, o, seed) {
  const s = Math.sign(o.at) || 1,
    a = lay(parted(o.at, o.at, o.wide, LEAVE), S0);
  if (kind === 'drape')
    return settle({
      root: a,
      theta: Math.abs(o.at) * rad,
      length: Math.max(0.5, LEAVE - o.end),
      x: a.x + s * o.out,
      land: o.land,
      lift: o.lift,
      bow: o.bow,
      turn: seed * 3,
    });
  const P = [a];
  for (let i = 1; i <= 6; i++) {
    const t = i / 6,
      p = V(
        a.x + s * (o.out * smooth(-0.15, 0.85, t) + (o.bow || 0) * Math.sin(Math.PI * Math.min(1, t * 1.25))),
        lerp(LEAVE, o.end, t),
        a.z + o.fwd * smooth(-0.2, 1.15, t),
      );
    for (let k = 0; k < 3; k++) {
      const d = wear(p.x, p.y, p.z);
      if (d < 0.03 && p.y < -1.2) p.z += Math.sign(o.fwd || 1) * (0.03 - d);
    }
    P.push(p);
  }
  return curled(guide(P), o);
}
function falling(o, H, i, { seed, layer }) {
  const s = Math.sign(o.at) || 1,
    length = H.length,
    C = comb(o, seed),
    M = C.loop.length,
    w = o.full,
    rows = Math.round(clamp((S0 + length) * 26, 40, 110));
  const g = sheet(rows, M, (v, u) => {
    const c = C.loop[Math.round(u * M) % M],
      face = c.face,
      a = C.side(c, smooth(0.74, 1, v)),
      q = lerp(0.002, S0 + length, v),
      d = q - S0,
      open = smooth(0, 1.5, q),
      k = smooth(o.taper, 1, d / length),
      vault =
        (o.bulge * 0.4 + w * o.bulge * 6) * (1 - Math.abs(a) ** 2.4) * open * lerp(1, 0.45, k) - C.dent(c, smooth(0.4, 0.95, v)) * o.thick * 0.35,
      thick =
        o.thick *
        open *
        (1 - 0.3 * k) *
        (1 +
          0.55 *
            Math.exp(
              -(((d - 1) / 0.8) ** 2),
            )) /* where it turns over on the shoulder one sees its edge: thin as a ribbon it looked pinched off there */,
      up = v === 1 ? thick * 0.5 : face ? thick + vault : 0,
      join = smooth(-0.15, 0.55, d);
    const A = join < 1 ? lay(parted(o.at + a * o.wide, o.at, o.wide, heightAt(q)), q, o.lift * open + up) : V(),
      put = (p) => {
        p.aux = [a, v, seed, layer];
        p.free = tint(o);
        p.ink = smooth(0.02, 0.2, v) * lerp(0.55, 1, smooth(0.25, 0.5, v)) + C.fold(c, smooth(0.35, 0.7, v));
        p.net = [i * 2 + (a + 1) / 2, clamp((d / length) * NETS.fall.segs, -0.5, NETS.fall.segs)];
        return p;
      };
    if (join <= 0) return put(A);
    const wide = lerp(o.wide * rad * 0.84, w, smooth(0.1, 0.7, d)) * lerp(1, o.tip, k ** 1.3),
      m = H.at(d + C.drop(c) * smooth(0.45, 1, v)),
      e = V().crossVectors(m.n, m.t).normalize(),
      p = m.p.clone().addScaledVector(e, a * wide * (1 + 0.22 * m.on) * SIDE);
    rest(p, o.lift + 0.012, m.on, m.n);
    p.addScaledVector(m.n, up + (1 - m.on) * o.lift);
    return put(A.lerp(p, join));
  });
  return calm(
    g,
    (q) =>
      V(q.x * 0.6, q.y, q.z)
        .sub(V(0, q.y, -0.6))
        .normalize()
        .lerp(round(q), smooth(-1.2, -0.3, q.y))
        .normalize(),
    (q) => lerp(0.5, 0.75, smooth(-1.3, -0.4, q.y)),
  );
}

// ---- a thin strand; at(t) -> { p, n, side }. It swells and runs out to nothing, and has a chain of its own
function thin(k, w, at, { seed, layer, v0 = 0.35, v1 = 1, rows = 56 }) {
  return sheet(rows, 4, (t, u) => {
    const { p, n, side } = at(t),
      i = Math.round(u * 4) % 4,
      b =
        w *
        Math.min(1, smooth(-0.02, 0.3, t) + 0.05) *
        lerp(1, 0.55, smooth(0.45, 0.93, t)) *
        Math.sqrt(1 - smooth(0.93, 1.002, t)); /* no hair may run out to a thread: it keeps its width and ends in a short point */
    p.addScaledVector(side, [1, 0, -1, 0][i] * b).addScaledVector(n, [0, 1, 0, -1][i] * b * 0.6);
    p.aux = [[0.3, 0, -0.3, 0][i], lerp(v0, v1, t), seed, layer];
    p.net = [k, t * NETS.fine.segs];
    p.ink = 0.55;
    return p;
  });
}
// a strand that falls by itself: the way a lock would take there, only as thin as a hair
const stray = (o, seed) => {
  const own = { ...o, wide: 2 },
    H = wayOf(o.fwd ? 'hang' : 'drape', own, seed);
  return alongLock({ ...o, beside: 0, reach: 1, lift: 0 }, { o: { ...own, full: 0 }, H }, seed);
};
const along = (f) => (t) => {
  const p = f(t),
    T = V()
      .subVectors(f(t + 0.01), f(t - 0.01))
      .normalize(),
    n = round(p);
  n.addScaledVector(T, -n.dot(T)).normalize();
  return { p, n, side: V().crossVectors(n, T).normalize() };
};
const onShell = (o, seed) => {
  const at = Math.abs(o.at) >= 100 && o.end < -0.6 ? (a, s, d) => back(a < 0 ? 360 + a : a, s, d) : lay,
    s0 = way(o.from),
    s1 = way(o.end);
  return along(
    (t) =>
      at(
        parted(o.at + o.bend * t * t + o.wave * Math.sin(t * 4 + seed * TAU) * t, o.at, 2, heightAt(lerp(s0, s1, t))),
        lerp(s0, s1, t),
        0.004 +
          (o.lift + o.puff * Math.sin(Math.PI * clamp((t - 0.25) / 0.85)) ** 1.2) *
            (o.on || Math.abs(o.at) < 100 ? smooth(0, 1.2, lerp(s0, s1, t)) : smooth(0.5, 2.2, lerp(s0, s1, t))),
      ) /* as the locks do it: at the crown it lies on the skull, further down on them */,
  );
};
const alongLock = (o, L, seed) => (t) => {
  const s = Math.sign(L.o.at) || 1,
    d = lerp(0.3 - S0, L.H.length * o.reach, t) /* from the crown on */,
    m = L.H.at(Math.max(0, d)),
    e = V().crossVectors(m.n, m.t).normalize().multiplyScalar(SIDE),
    p = m.p.clone().addScaledVector(e, s * (o.beside * L.o.full * lerp(1, 0.55, t) + 0.006 * o.wave * Math.sin(d * 2.6 + seed * TAU) * t));
  rest(p, L.o.lift + 0.02, m.on, m.n);
  p.addScaledVector(m.n, o.lift + L.o.lift * (1 - m.on));
  return {
    p: lay(
      parted(L.o.at + s * Math.sign(o.beside) * L.o.wide * 0.9, L.o.at, L.o.wide, heightAt(S0 + d)),
      S0 + d,
      (L.o.lift + 0.05) * smooth(0, 1.2, S0 + d) + 0.004,
    ).lerp(p, smooth(-0.1, 0.5, d)),
    n: m.n.clone(),
    side: e,
  };
};

// ---- the shade of the fringe on the forehead: its lower edge over the angle (height, which chain); WIDE: half of what it covers (radians)
export const FRINGE = { wide: 1.45 };
const LAYER = { front: 0, fall: 0.45, back: 0.5 };

// Which lock covers which where two lie on each other (toon.js, rise): a number for every lock, further out = higher, in the same steps from one lock to the next
const STEP = 0.045,
  ranked = (geos, ranks) => {
    const out = merge(geos),
      a = new Float32Array(out.attributes.position.count);
    let o = 0;
    geos.forEach((g, i) => {
      const n = g.attributes.position.count;
      a.fill(ranks[i], o, o + n);
      o += n;
    });
    out.setAttribute('rank', new THREE.BufferAttribute(a, 1));
    return out;
  };
const inLayer = (l, L) => {
  const same = L.filter((k) => k.layer === l.layer),
    lifts = same.map((k) => k.o.lift),
    low = Math.min(...lifts),
    high = Math.max(...lifts);
  return (high > low ? (0.75 * (l.o.lift - low)) / (high - low) : 0) + 0.25 * (same.indexOf(l) % 2);
};
const height = (l) => (l.layer.kind === 'drape' ? l.o.lift + 0.2 * l.o.land : l.o.lift + 0.3 * l.o.fwd + (l.o.fwd > 0 ? 0.1 : 0)),
  beside2 = (L) => {
    const thick = (k) => (k.layer.kind === 'drape' ? 0.7 * (k.o.thick + k.o.bulge * (0.4 + 6 * k.o.full)) : STEP),
      under = (k, l) => k !== l && Math.sign(k.o.at) === Math.sign(l.o.at) && (height(k) < height(l) || (height(k) === height(l) && k.id < l.id));
    return L.map((l) => L.reduce((s, k) => s + (under(k, l) ? thick(k) : 0), 0));
  }; // on her chest and shoulders a whole lock lies under the next one: it has to come up by the thickness of that lock

export function createHair(cloth) {
  const kept = new Map(),
    n = 4096 /* with 512 the shade had stairs from near by */,
    h = THREE.DataUtils.toHalfFloat,
    edge = new THREE.DataTexture(new Uint16Array(n * 4), n, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  edge.minFilter = edge.magFilter = THREE.NearestFilter;
  // what one sees between the locks: a dark inside, and the cap under everything
  // made of locks too, in two rows, each with its own end: as one sheet it looked cut off with scissors, and beside her neck it was one flat dark
  const inner = (low, net) =>
    merge(
      Array.from({ length: 17 }, (_, i) => {
        const own = (k) => {
            const v = Math.sin((i + 1) * k) * 43758.5453;
            return v - Math.floor(v);
          },
          deep = i % 2,
          c = (i - 8) / 8,
          half = 0.105 + 0.03 * own(3.1),
          end = lerp(
            low +
              lerp(0.1, 0.9, smooth(-1.3, -2.4, low)) /* short hair: torn ends beside the neck would be seen from the front */ *
                own(7.7) *
                (1 - 0.4 * deep),
            -1.45 - 0.5 * own(5.3),
            smooth(0.86, 1, Math.abs(c)) * 0.35,
          ),
          lift = deep ? -0.19 : -0.125,
          seed = (i * 0.618) % 1;
        return sheet(44, 12, (v, u) => {
          const a = u * TAU,
            C = Math.cos(a),
            x = Math.sign(C) * Math.abs(C) ** 0.8,
            y = lerp(0.2, end - 0.05 * Math.abs(x) ** 4, v),
            w = lerp(88, 68, smooth(-0.9, -1.6, y)),
            at = 180 + c * w * 0.94,
            phi = at + x * half * w * lerp(1, 0.72, smooth(0.6, 1, v)),
            lid = v === 0 || v === 1 ? 0 : 1,
            p = back(phi, y > MID ? Q * 0.93 : way(y), lift + Math.sin(a) * 0.028 * lid + 0.02 * (1 - x * x) * Math.sign(Math.sin(a) || 1) * lid);
          p.aux = [x, v, seed, 1];
          p.net = net(phi, y, at);
          p.ink = 0.75 * smooth(0.1, 0.3, v);
          return p;
        });
      }),
    );
  const cap = sheet(30, 72, (v, u) => {
    const at = smooth(0.8, 0.92, Math.abs(Math.sin(u * TAU))),
      p = lay(u * 360 + 1e-3, lerp(0, Q * 1.02 + 0.34 * at, v), -0.03 - 0.02 * at);
    p.aux = [0, v, 0, 1];
    p.ink = 0;
    return p;
  });
  let last = {},
    ways = new Map();
  // Only the locks that changed are made anew. Gives the geometry of every net that is different now.
  function build(style) {
    const nets = { front: [], fall: [], back: [], fine: [] },
      seen = new Set();
    ways = new Map();
    const make = (id, key, fn) => {
      const k = `${id}|${key}`;
      seen.add(k);
      let g = kept.get(k);
      if (!g) kept.set(k, (g = fn()));
      return g;
    };
    for (const layer of style.layers)
      for (const lock of layer.locks) {
        const L = { layer, lock, id: lock.id, o: full(layer, lock), seed: seedOf(lock.id) };
        L.key = JSON.stringify(L.o);
        if (!layer.hidden && !lock.hidden) nets[layer.net].push(L);
      }
    // from her right to her left; two chains to a lock that hangs beside the face
    nets.front.sort((a, b) => a.o.at - b.o.at);
    nets.fall.sort((a, b) => a.o.at - b.o.at);
    const room = (list, name, k = 1) => {
      const most = Math.floor(NETS[name].cols / k);
      if (list.length > most) {
        console.warn(`${name}: only ${most} locks can move by themselves`);
        list.length = most;
      }
      return list;
    };
    room(nets.front, 'front');
    room(nets.fall, 'fall', 2);
    room(nets.fine, 'fine');
    const out = {},
      changed = (net, key) => (last[net] === key ? false : ((last[net] = key), true)),
      keyOf = (list) => list.map((l) => l.id + l.key).join();

    if (changed('front', keyOf(nets.front))) {
      const L = nets.front,
        top = VESPER
          ? crownLocks({ lay, way, Q, rad, soften: (g) => calm(g, round, 0.6) })
          : []; /* they lie fast on her head and ride on the root of the first chain */
      out.front = ranked(
        [
          ...L.map((l, i) => {
            const g = make(l.id, l.key, () =>
              shell(l.o, { seed: l.seed, layer: l.layer.under ? 0.2 : 0, at: lay, net: (phi, y, v) => [0, v * NETS.front.segs] }),
            );
            const a = g.attributes.net.array;
            for (let k = 0; k < a.length; k += 2) a[k] = i;
            return g;
          }),
          ...top,
        ],
        [
          ...L.map((l) => (l.layer.under ? 0 : STEP) + STEP * inLayer(l, L)),
          ...top.map((_, i) => {
            return STEP * (2 + CROWN[i].up) + (i % 3) * 0.006;
          }),
        ],
      );
      cloth.hang(
        'front',
        (i, v) => {
          const l = L[Math.min(i, L.length - 1)];
          return lay(midOf(l.o, l.seed)(v), lerp(0.03, way(l.o.end), v), offOf(l.o)(v));
        },
        {
          firm: L.map((l) => l.o.stiff),
          used: L.length,
          wide: L.map((l) => l.o.wide * rad * 0.85),
          per: L.map((l) => (l.layer.id.startsWith('temple') ? FREE : {})),
        },
      );
      const d = edge.image.data,
        E = L.map((l) => ({ m: midOf(l.o, l.seed)(1), w: l.o.wide * lerp(1, l.o.tip, 0.7), y: l.o.end, cut: comb(l.o, l.seed).cut }));
      const Y = [],
        K = [];
      for (let i = 0; i < n; i++) {
        const a = (((i + 0.5) / n - 0.5) * 2 * FRINGE.wide) / rad;
        let y = 1,
          k = 0,
          near = 1e9;
        E.forEach((e, j) => {
          const x = (a - e.m) / e.w;
          if (Math.abs(x) < near) {
            near = Math.abs(x);
            if (y === 1) k = j;
          }
          if (Math.abs(x) <= 1) {
            const q = e.y - e.cut(x);
            if (q < y) {
              y = q;
              k = j;
            }
          }
        });
        if (y === 1) y = E[k].y + 0.05;
        Y.push(Math.max(-0.255, y - 0.045));
        K.push(k);
      }
      // pointed ends leave slits between them that threw broken slivers of shade on her brow: what is narrower than a lock is filled up
      const near = (A, f, w) => A.map((_, i) => f(...A.slice(Math.max(0, i - w), i + w + 1))),
        w = VESPER ? Math.max(1, Math.round(n * 0.006)) : 0,
        mean = (...a) => a.reduce((s, v) => s + v, 0) / a.length,
        Z = w ? near(near(near(near(near(near(Y, Math.min, w), Math.max, w), Math.max, w), Math.min, w), mean, w), mean, w) : Y;
      Z.forEach((y, i) => d.set([h(y), h(K[i]), h(0), h(1)], i * 4));
      edge.needsUpdate = true;
    }
    for (const l of nets.fall) l.H = make(l.id + '~', l.key, () => wayOf(l.layer.kind, l.o, l.seed));
    for (const l of nets.fall) ways.set(l.id, l);
    if (changed('fall', keyOf(nets.fall))) {
      const L = nets.fall;
      out.fall = ranked(
        L.map((l, i) => {
          const g = make(l.id, l.key, () => falling(l.o, l.H, 0, { seed: l.seed, layer: LAYER.fall }));
          const a = g.attributes.net.array;
          for (let k = 0; k < a.length; k += 2) a[k] = i * 2 + (a[k] % 2 === 1 ? 1 : a[k] % 1);
          return g;
        }),
        beside2(L),
      );
      cloth.hang(
        'fall',
        (c, v) => {
          const l = L[Math.min(c >> 1, L.length - 1)],
            d = v * l.H.length,
            m = l.H.at(d),
            e = V().crossVectors(m.n, m.t).normalize().multiplyScalar(SIDE);
          return m.p
            .clone()
            .addScaledVector(m.n, 0.03 + l.o.lift)
            .addScaledVector(e, (c % 2 ? 0.7 : -0.7) * l.o.full * smooth(-0.1, 0.6, d));
        },
        {
          firm: L.flatMap((l) => [l.o.stiff, l.o.stiff]),
          used: L.length * 2,
          wide: L.flatMap((l) => [l.o.full * 0.45, l.o.full * 0.45]),
          per: L.flatMap((l, i) => [i, i].map((row) => (l.layer.kind === 'drape' ? { row } : { row, lay: 0 }))),
        },
      );
      // the chains whose movement the shade on her chest follows: the longest one on each side
      const long = (s) => {
          let b = 0,
            y = 0;
          L.forEach((l, i) => {
            if (Math.sign(l.o.at) === s && l.layer.kind === 'drape' && l.o.end < y) {
              y = l.o.end;
              b = i;
            }
          });
          return b;
        },
        two = [long(-1), long(1)];
      out.lead = [...two.map((b) => b * 2), ...two.map((b) => (L[b] ? L[b].H.length : 3) / NETS.fall.segs)];
    }
    if (changed('back', keyOf(nets.back))) {
      // the layers from the outside in; each has its own row of chains, as long as its longest lock, and throws its shade on the next one
      const rows = style.layers
          .filter((l) => l.net === 'back' && nets.back.some((k) => k.layer === l))
          .slice(0, BACKS.length)
          .map((layer, i) => {
            const L = nets.back.filter((l) => l.layer === layer);
            return { i, L, seg: (NETS.back.top - Math.min(...L.map((l) => l.o.end))) / NETS.back.segs, keys: keyOf(L) };
          }),
        last = rows[rows.length - 1];
      // the dark inside ends above the shortest lock of the lowest layer, further above it the shorter the hair is
      const least = last ? Math.max(-6, ...last.L.map((l) => l.o.end)) : -1,
        low = Math.min(-0.2, least + lerp(0.3, 0.05, smooth(-1.4, -4.25, least))),
        cover = (T) => (phi) => {
          let m = 0,
            w = 1e-4;
          for (const { o } of T) {
            const k = Math.exp(-(((phi - o.at - o.bend) / (o.wide * 0.75)) ** 2));
            m += o.end * k;
            w += k;
          }
          return m / w;
        };
      if (last) {
        out.back = ranked(
          [
            ...rows.flatMap((r) =>
              r.L.map((l) =>
                make(l.id, `${l.key}${r.i}${r.seg}${r.i ? rows[r.i - 1].keys : ''}`, () =>
                  shell(l.o, {
                    seed: l.seed,
                    layer: r.i ? 0.75 : LAYER.back,
                    at: back,
                    net: (phi, y, v, at) => onBack(r.i, r.seg)(phi, y, at),
                    over: r.i ? cover(rows[r.i - 1].L) : null,
                    ink: 0.8,
                  }),
                ),
              ),
            ),
            make('inner', `${low} ${last.i} ${last.seg}`, () => inner(low, onBack(last.i, last.seg))),
          ],
          [...rows.flatMap((r) => r.L.map((l) => STEP * (0.8 + (rows.length - 1 - r.i) * 1.5 + inLayer(l, r.L)))), 0],
        );
        cloth.hang('back', (i, y) => back(100 + 16 * (i % ROW), way(y), [0.09, 0.03, -0.03][(i / ROW) | 0]), {
          used: rows.length * ROW,
          wide: [0.13],
          per: Array.from({ length: NETS.back.cols }, (_, i) => {
            const row = (i / ROW) | 0;
            return { row, ...BACKS[row], seg: rows[row]?.seg ?? NETS.back.seg };
          }),
        });
      }
    }
    if (changed('fine', keyOf(nets.fine) + nets.fine.map((l) => ways.get(l.o.on)?.key).join())) {
      const L = nets.fine.filter((l) => !l.o.on || ways.has(l.o.on));
      for (const l of L)
        l.at = l.layer.kind === 'stray' ? stray(l.o, l.seed) : l.o.on ? alongLock(l.o, ways.get(l.o.on), l.seed) : onShell(l.o, l.seed);
      out.fine = L.length
        ? ranked(
            L.map((l, i) => {
              const g = make(l.id, l.key + (ways.get(l.o.on)?.key ?? ''), () =>
                thin(0, l.o.full, l.at, { seed: l.seed, layer: l.o.on || l.layer.kind === 'stray' ? 0.45 : Math.abs(l.o.at) >= 100 ? 0.5 : 0 }),
              );
              const a = g.attributes.net.array;
              for (let k = 0; k < a.length; k += 2) a[k] = i;
              return g;
            }),
            L.map((l) =>
              l.layer.kind === 'stray'
                ? 0.012 /* it stays where it is: brought forward like the others it would show through her arm */
                : l.o.on
                  ? beside2(nets.fall)[nets.fall.indexOf(ways.get(l.o.on))] + 0.02
                  : Math.abs(l.o.at) >= 100
                    ? STEP * 5
                    : STEP * 2.2,
            ),
          )
        : null;
      if (L.length)
        cloth.hang('fine', (i, t) => L[Math.min(i, L.length - 1)].at(t).p, { firm: L.map((l) => l.o.stiff), used: L.length, wide: [0.012] });
    }
    for (const k of kept.keys()) if (!seen.has(k)) kept.delete(k);
    return out;
  }
  // where a lock begins to be seen and where its tip is, at rest
  function ends(style, layer, lock) {
    const o = full(layer, lock),
      seed = seedOf(lock.id);
    if (layer.net === 'fall') {
      const H = wayOf(layer.kind, o, seed);
      return [lay(o.at, 1.1, o.lift), H.at(H.length).p];
    }
    if (layer.kind === 'stray') {
      const f = stray(o, seed);
      return [f(0.15).p, f(1).p];
    }
    if (layer.kind === 'strand') {
      if (o.on && !ways.has(o.on)) return null;
      const f = o.on ? alongLock(o, ways.get(o.on), seed) : onShell(o, seed);
      return [f(0.15).p, f(1).p];
    }
    const at = layer.back ? back : lay;
    return [at(midOf(o, seed)(0.4), 1.1, offOf(o)(0.4)), at(midOf(o, seed)(1), way(o.end), offOf(o)(1))];
  }
  return { build, ends, cap, edge };
}
