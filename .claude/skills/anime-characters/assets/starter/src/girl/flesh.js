// Her body as one solid: how far any place in space is from her skin. Chest, hips, arms and legs flow into each other, so shoulders, hips and the small of the back are real, and every garment is made from this shape.
// Measures, in heads (1.96 units; the crown is at 0.96, the chin at -1): 7.3 tall, shoulders 1.2 wide, waist 0.66, hips 1.05; waist at 2.75 heads, legs from the middle down, knees at 72 parts of her height.
import * as THREE from 'three/webgpu';
import { TAU, V, clamp, curve, lerp, smooth } from './build.js';
import { shape } from './shapes.js';
import { CLAUDE, VESPER } from './who.js';
const FULL = VESPER ? 1 : 0; // Vesper is a grown woman with an hourglass figure: a narrower waist, more chest, hips and thighs
const SLIM = CLAUDE ? 0 : 1; // Clover wears ivory shorts, and white looks broader than black: with the same hips they were a box. Hers are a little narrower and run into the thighs

// a curve read from a table: the shape is asked for millions of times
export const table = (pts) => {
  const f = curve(pts),
    a = Math.min(...pts.map((p) => p[0])),
    b = Math.max(...pts.map((p) => p[0])),
    n = 512,
    T = Float32Array.from({ length: n + 2 }, (_, i) => f(a + ((b - a) * i) / n)),
    k = n / (b - a);
  return (x) => {
    const q = (x < a ? 0 : x > b ? b - a : x - a) * k,
      i = q | 0;
    return T[i] + (T[i + 1] - T[i]) * (q - i);
  };
};
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const hyp = Math.hypot;

// ---- the trunk: half width, front and back at every height
const W = table([
  [-1.1, 0.278],
  [-1.3, 0.288],
  [-1.42, 0.345],
  [-1.56, 0.45],
  [-1.74, 0.63],
  [-1.95, 0.77],
  [-2.2, 0.83],
  [-2.55, 0.825],
  [-3.1, 0.765],
  [-3.65, 0.665 - 0.045 * FULL],
  [-4.02, 0.625 - 0.085 * FULL],
  [-4.32, 0.7 - 0.02 * FULL],
  [-4.66, 0.83 + 0.05 * FULL],
  [-5.05, 0.94 - 0.035 * SLIM + 0.18 * FULL],
  [-5.42, 0.98 - 0.06 * SLIM + 0.26 * FULL],
  [-5.8, 0.9 - 0.06 * SLIM + 0.2 * FULL],
  [-6.2, 0.58],
]);
const F = table([
  [-1.1, 0.125],
  [-1.4, 0.1],
  [-1.6, 0.17],
  [-2.05, 0.34],
  [-2.6, 0.42],
  [-3.2, 0.365],
  [-3.7, 0.325],
  [-4.02, 0.32],
  [-4.32, 0.365],
  [-4.66, 0.41],
  [-5.1, 0.4],
  [-5.6, 0.28],
  [-6.2, 0.1],
]);
const K = table([
  [-1.1, -0.43],
  [-1.4, -0.5],
  [-1.65, -0.55],
  [-2.15, -0.68],
  [-2.65, -0.67],
  [-3.2, -0.54],
  [-3.7, -0.41],
  [-4.02, -0.35],
  [-4.32, -0.4],
  [-4.66, -0.54],
  [-5.1, -0.68],
  [-5.6, -0.62],
  [-6.2, -0.3],
]);
// ---- how she stands: weight on her right leg, that hip out and higher, the shoulder over it lower
const CX = table([
    [-6.2, -0.04],
    [-5.1, -0.035],
    [-4.05, -0.015],
    [-2.75, 0.006],
    [-1.7, 0.0],
    [-1.2, 0],
  ]),
  ROLL = table([
    [-6.1, -0.012],
    [-4.8, -0.012],
    [-4.0, 0],
    [-3.6, 0],
    [-2.85, 0.035],
    [-2.05, 0.035],
    [-1.6, 0],
  ]) /* only a trace: with more the belt ran downhill and her waist looked crooked */,
  TURN = table([
    [-5.9, -0.02],
    [-4.8, -0.015],
    [-3.9, 0],
    [-2.8, 0.09],
    [-2.05, 0.08],
    [-1.6, 0],
  ]);
export const spine = (y) => CX(y);
// from the room into the trunk that stands straight, and back
const into = (x, y, z, o) => {
  const q = y - ROLL(y) * (x - CX(y)),
    a = TURN(q),
    s = Math.sin(a),
    c = Math.cos(a),
    dx = x - CX(q),
    dz = z + 0.1;
  o[0] = dx * c - dz * s;
  o[1] = q;
  o[2] = dz * c + dx * s - 0.1;
  return o;
};
export const stand = (p, y = p.y) => {
  const a = TURN(y),
    s = Math.sin(a),
    c = Math.cos(a),
    x = p.x,
    z = p.z + 0.1,
    X = x * c + z * s;
  return p.set(X + CX(y), p.y + ROLL(y) * X, z * c - x * s - 0.1);
};

export const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx,
    b = (y - cy) / ry,
    c = (z - cz) / rz,
    k = hyp(a, b, c),
    g = hyp(a / rx, b / ry, c / rz);
  return g < 1e-6 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / g;
};
const o3 = [0, 0, 0];
// soft: how far cloth bridges the hollow between the shapes (0 skin, 1 a coat)
function trunk(x, y, z, soft) {
  const [px, py, pz] = into(x, y, z, o3),
    w = W(py),
    f = F(py),
    b = K(py),
    m = (f + b) / 2,
    d = pz > m ? f - m : m - b,
    ax = Math.abs(px),
    r = hyp(ax, pz - m),
    e = pz > m ? 2.25 : 2.1,
    rho = ((ax / w) ** e + (Math.abs(pz - m) / d) ** e) ** (1 / e);
  let q = rho < 1e-4 ? -Math.min(w, d) : (rho - 1) * (r / rho);
  if (py < -5.4) q = Math.max(q, -5.95 - py);
  // the chest, a full soft shape that hangs a little; over cloth both sides become one
  if (py < -1.8 + 0.2 * FULL && py > -3.9 - 0.2 * FULL && pz > -0.4 - 0.5 * FULL) {
    const s = 1.0 + 0.12 * soft;
    q = smin(
      q,
      egg(
        ax,
        py,
        pz,
        0.4 - 0.025 * soft + 0.02 * FULL,
        -2.83 - 0.01 * FULL,
        0.31 + 0.055 * FULL,
        (0.405 + 0.055 * FULL) * s,
        0.43 + 0.05 * FULL,
        0.455 + 0.07 * FULL,
      ),
      0.2 + 0.16 * soft,
    );
  }
  if (py < -4.5 + 0.6 * FULL && pz < 0.2 + 0.7 * FULL /* wide cloth bridges far: begun too near, it left a step in her jacket */)
    q = smin(
      q,
      egg(
        ax,
        py,
        pz,
        0.465 + 0.045 * FULL,
        -5.34,
        -0.33 - 0.03 * FULL,
        0.5 - 0.04 * SLIM + 0.09 * FULL,
        0.6 + 0.04 * FULL,
        0.44 + 0.06 * FULL,
      ) /* full to the side, not to the back: seen from beside her it stuck out */,
      0.22 + 0.15 * soft,
    );
  return q;
}
// ---- limbs: a chain of two bones with a radius along each
const bone = (A, B, r, bend = null) => {
  const d = V().subVectors(B, A),
    l2 = d.lengthSq();
  return {
    A,
    B,
    l: Math.sqrt(l2),
    r: table(r),
    at: (x, y, z) => {
      const t = clamp(((x - A.x) * d.x + (y - A.y) * d.y + (z - A.z) * d.z) / l2);
      return t;
    },
    d,
    bend,
  };
};
const along = (b, x, y, z) => {
  const t = b.at(x, y, z);
  let cx = b.A.x + b.d.x * t,
    cy = b.A.y + b.d.y * t,
    cz = b.A.z + b.d.z * t;
  if (b.bend) {
    const k = Math.sin(t * Math.PI);
    cx += b.bend[0] * k;
    cz += b.bend[1] * k;
  }
  return hyp(x - cx, y - cy, z - cz) - b.r(t);
};
export const J = {
  shoulder: { 1: V(0.915, -2.01, -0.15), '-1': V(-0.915, -2.05, -0.13) },
  elbow: { 1: V(1.27, -3.93, -0.36), '-1': V(-1.31, -3.97, -0.33) },
  wrist: { 1: V(1.57, -5.53, 0.12), '-1': V(-1.66, -5.56, 0.17) },
  hip: { 1: V(0.51, -5.4, -0.08), '-1': V(-0.57, -5.37, -0.1) },
  knee: { 1: V(0.46, -8.53, 0.16), '-1': V(-0.53, -8.5, 0.02) },
  ankle: { 1: V(0.6, -11.4, -0.02), '-1': V(-0.5, -11.39, -0.2) },
};
export const LIMB = Object.fromEntries(
  [1, -1].map((s) => [
    s,
    {
      upper: bone(
        J.shoulder[s],
        J.elbow[s],
        [
          [0, 0.262],
          [0.13, 0.268],
          [0.3, 0.228],
          [0.5, 0.196],
          [0.78, 0.17],
          [1, 0.15],
        ],
        [s * 0.035, 0.03],
      ),
      fore: bone(J.elbow[s], J.wrist[s], [
        [0, 0.15],
        [0.24, 0.176],
        [0.6, 0.138],
        [0.9, 0.097],
        [1, 0.088],
      ]),
      thigh: bone(
        J.hip[s],
        J.knee[s],
        [
          [0, 0.485 - 0.035 * SLIM + 0.12 * FULL],
          [0.12, 0.505 - 0.05 * SLIM + 0.14 * FULL],
          [0.4, 0.458 - 0.035 * SLIM + 0.07 * FULL],
          [0.75, 0.343 - 0.01 * SLIM + 0.03 * FULL],
          [0.93, 0.278 - 0.012 * FULL],
          [1, 0.265 - 0.015 * FULL],
        ],
        [s * 0.06, 0.12],
      ),
      shin: bone(
        J.knee[s],
        J.ankle[s],
        [
          [0, 0.27 - 0.015 * FULL],
          [0.1, 0.285 - 0.02 * FULL],
          [0.3, 0.415 - 0.055 * FULL],
          [0.5, 0.34 - 0.025 * FULL],
          [0.74, 0.19],
          [0.9, 0.136],
          [1, 0.124],
        ],
        [s * 0.06, -0.13],
      ),
    },
  ]),
);
const arm = (s, x, y, z) => smin(along(LIMB[s].upper, x, y, z), along(LIMB[s].fore, x, y, z), 0.16),
  leg = (s, x, y, z) => smin(along(LIMB[s].thigh, x, y, z), along(LIMB[s].shin, x, y, z), 0.32);
export const part = { trunk, arm, leg };
export const torso =
  (soft = 0) =>
  (x, y, z) =>
    trunk(x, y, z, soft);
export const upper =
  (soft = 0) =>
  (x, y, z) => {
    let d = trunk(x, y, z, soft);
    const a = x > 0 ? arm(1, x, y, z) : arm(-1, x, y, z);
    return smin(
      d,
      a,
      lerp(
        0.02,
        0.32,
        smooth(
          -2.95 + 0.37 * SLIM,
          -2.3 + 0.12 * SLIM,
          y,
        ) /* Clover's arms are bare: between arm and side the skin is not webbed further down than the pit of her arm */,
      ),
    );
  };
export const lower =
  (soft = 0) =>
  (x, y, z) =>
    smin(trunk(x, y, z, soft), Math.min(leg(1, x, y, z), leg(-1, x, y, z)), 0.22 + 0.1 * soft);
export const legs = () => (x, y, z) => Math.min(leg(1, x, y, z), leg(-1, x, y, z));

const D = 0.004; // the direction away from the skin
export const slope = (f, p, o = V()) =>
  o.set(f(p.x + D, p.y, p.z) - f(p.x - D, p.y, p.z), f(p.x, p.y + D, p.z) - f(p.x, p.y - D, p.z), f(p.x, p.y, p.z + D) - f(p.x, p.y, p.z - D));
// the nearest place that is `off` above a shape
export function onto(f, p, off = 0, n = 5) {
  const g = V();
  for (let i = 0; i < n; i++) {
    slope(f, p, g);
    const l = g.length() / (2 * D) || 1,
      e = (f(p.x, p.y, p.z) - off) / l;
    g.normalize();
    p.addScaledVector(g, -clamp(e, -0.25, 0.25));
  }
  return p;
}
// the outer edge of a shape at a height, seen from its middle: a = 0 front, a quarter = her left
export function ring(f, a, y, off = 0, far = 1.9, cx = CX(y), cz = -0.08) {
  const s = Math.sin(a),
    c = Math.cos(a);
  let lo = 0.05,
    hi = far;
  for (let r = far; r > 0.05; r -= 0.08)
    if (f(cx + s * r, y, cz + c * r) < off) {
      lo = r;
      hi = r + 0.08;
      break;
    }
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (f(cx + s * m, y, cz + c * m) < off) lo = m;
    else hi = m;
  }
  return V(cx + s * lo, y, cz + c * lo);
}

// A shape made into a surface (surface nets): only the cells near the skin are looked at, every corner is moved exactly on to it. cut(p) > 0 is kept: the edge is cut clean through the triangles and gets a lip, so cloth has thickness.
// paint(p, n) may give { aux: [4], free, ink, net }. calm: a smoother shape that the light sees.
export const skinOf = (f, o) => shape([o.box, o.cell, o.off, o.lip, o.exact, o.skip], () => grow(f, o));
function grow(f, { box, cell = 0.05, off = 0, cut = null, lip = 0.05, paint = null, calm = null, bump = null, exact = 1, skip = 1.7 }) {
  const g = bump ? (x, y, z) => f(x, y, z) - off - bump(x, y, z) : (x, y, z) => f(x, y, z) - off,
    [lo, hi] = box,
    B = 6,
    n = lo.map((a, i) => Math.ceil((hi[i] - a) / (cell * B))),
    size = cell * B,
    P = [],
    idx = [],
    S = [n[0] * B + 1, n[1] * B + 1, n[2] * B + 1],
    key = (i, j, k) => i + S[0] * (j + S[1] * k),
    val = new Float32Array(S[0] * S[1] * S[2]).fill(NaN),
    id = new Int32Array(val.length).fill(-1),
    at = (i, j, k) => {
      const q = key(i, j, k),
        v = val[q];
      return v === v ? v : (val[q] = g(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell));
    };
  const cells = [];
  for (let c = 0; c < n[2]; c++)
    for (let b = 0; b < n[1]; b++)
      for (let a = 0; a < n[0]; a++) {
        if (Math.abs(g(lo[0] + (a + 0.5) * size, lo[1] + (b + 0.5) * size, lo[2] + (c + 0.5) * size)) > size * skip) continue;
        for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) cells.push([a * B + i, b * B + j, c * B + k]);
      }
  const C8 = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [q & 1, (q >> 1) & 1, q >> 2]),
    E12 = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E12.push([a, a | b]);
  for (const [i, j, k] of cells) {
    const v = C8.map(([a, b, c]) => at(i + a, j + b, k + c));
    let m = 0;
    for (const q of v) if (q < 0) m++;
    if (!m || m === 8) continue;
    let x = 0,
      y = 0,
      z = 0,
      c = 0;
    for (const [a, b] of E12)
      if (v[a] < 0 !== v[b] < 0) {
        const t = v[a] / (v[a] - v[b]),
          A = C8[a],
          Q = C8[b];
        x += lerp(A[0], Q[0], t);
        y += lerp(A[1], Q[1], t);
        z += lerp(A[2], Q[2], t);
        c++;
      }
    id[key(i, j, k)] = P.length;
    P.push(onto(g, V(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell), 0, bump ? 2 : exact));
  }
  for (const [i, j, k] of cells) {
    const v = at(i, j, k) < 0;
    for (const [d, u, w] of [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
    ]) {
      if (at(i + d[0], j + d[1], k + d[2]) < 0 === v) continue;
      const c = (a, b) => id[key(i - a * u[0] - b * w[0], j - a * u[1] - b * w[1], k - a * u[2] - b * w[2])],
        q = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)];
      if (q.some((x) => !(x >= 0))) continue;
      if (v) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  let tri = idx;
  const rimmed = [];
  if (cut) {
    const c = P.map(cut),
      mid = new Map();
    tri = [];
    const split = (a, b) => {
      const q = a < b ? a + '_' + b : b + '_' + a;
      let m = mid.get(q);
      if (m === undefined) {
        const p = P[a].clone().lerp(P[b], c[a] / (c[a] - c[b]));
        m = P.length;
        P.push(p);
        c.push(0);
        mid.set(q, m);
      }
      return m;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const T = [idx[t], idx[t + 1], idx[t + 2]],
        k = T.map((q) => c[q] > 0),
        m = k.filter(Boolean).length;
      if (m === 3) tri.push(...T);
      else if (m) {
        const o = m === 1 ? k.indexOf(true) : k.indexOf(false),
          [a, b, d] = [T[o], T[(o + 1) % 3], T[(o + 2) % 3]],
          x = split(a, b),
          y = split(a, d);
        if (m === 1) {
          tri.push(a, x, y);
          rimmed.push([x, y]);
        } else {
          tri.push(x, b, d, x, d, y);
          rimmed.push([y, x]);
        }
      }
    }
  }
  const N = P.map((p) => slope(g, p).normalize()),
    soft = calm ? P.map((p) => slope(calm, p).normalize()) : N,
    X = P.map((p, i) => (paint ? paint(p, N[i]) : {})),
    pos = [],
    nor = [],
    sof = [],
    aux = [],
    more = [],
    net = [],
    map = new Map(),
    out = [];
  const put = (i, sink = 0) => {
    const q = sink ? 'l' + i : i;
    let m = map.get(q);
    if (m === undefined) {
      m = pos.length / 3;
      map.set(q, m);
      const p = P[i],
        a = N[i],
        s = soft[i],
        x = X[i];
      pos.push(p.x - a.x * sink, p.y - a.y * sink, p.z - a.z * sink);
      nor.push(a.x, a.y, a.z);
      sof.push(s.x, s.y, s.z);
      aux.push(...(x.aux || [0, 0, 0, 0]));
      more.push(x.free || 0, x.ink ?? 1);
      net.push(...(x.net || [0, 0]));
    }
    return m;
  };
  for (const i of tri) out.push(put(i));
  if (lip)
    for (const [a, b] of rimmed) {
      const A = put(a),
        Bq = put(b),
        C = put(a, lip),
        E = put(b, lip);
      out.push(A, C, Bq, Bq, C, E);
    }
  const G = new THREE.BufferGeometry();
  for (const [name, arr, k] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['soft', sof, 3],
    ['aux', aux, 4],
    ['more', more, 2],
    ['net', net, 2],
  ])
    G.setAttribute(name, new THREE.Float32BufferAttribute(arr, k));
  G.setIndex(out);
  return G;
}
// The place between an arm and her side: as thick as the arm, from her trunk to the arm. No hair may hang there (cloth.js). Below 0: in it
export const between = (x, y, z) => {
  if (y > -2.1 || y < -5.4) return 9;
  const s = x > 0 ? 1 : -1,
    a = J.shoulder[s],
    b = J.elbow[s],
    c = J.wrist[s],
    low = y < b.y,
    t = low ? (b.y - y) / (b.y - c.y) : (a.y - y) / (a.y - b.y),
    p = low ? b : a,
    q = low ? c : b,
    X = Math.abs(p.x + (q.x - p.x) * t),
    Z = p.z + (q.z - p.z) * t,
    r = low ? 0.16 - 0.06 * t : 0.25 - 0.09 * t;
  return Math.max(Math.abs(z - Z) - r, Math.abs(x) - X, 0.45 - Math.abs(x), y + 2.1, -5.4 - y);
};
