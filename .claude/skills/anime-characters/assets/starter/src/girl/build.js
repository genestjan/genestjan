// Tools for building smooth closed shapes out of curves.
import * as THREE from 'three/webgpu';
import { shape } from './shapes.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// How slim the head is: the face by SLIM
export const SLIM = 0.95;

// A curve through [x, y] points that never overshoots (Fritsch-Carlson).
export function curve(points) {
  const p = [...points].sort((a, b) => a[0] - b[0]),
    n = p.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0],
      t = (x - p[i][0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// A sheet of rows x cols cells. at(v, u) gives the place (Vector3) and may carry { aux: [4], free, ink } on it. Closed sheets share the normals of their seam.
export function sheet(rows, cols, at, { closed = true, flip = false } = {}) {
  const P = [],
    pos = [],
    aux = [],
    more = [],
    net = [],
    idx = [],
    W = cols + 1;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const q = at(j / rows, i / cols);
      P.push(q);
      pos.push(q.x, q.y, q.z);
      aux.push(...(q.aux || [i / cols, j / rows, 0, 0]));
      more.push(q.free || 0, q.ink ?? 1);
      net.push(...(q.net || [0, 0]));
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * W + i,
        b = a + 1,
        c = a + W,
        d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  if (closed)
    for (let j = 0; j <= rows; j++) {
      const a = j * W,
        b = a + cols,
        s = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, s.x, s.y, s.z);
      n.setXYZ(b, s.x, s.y, s.z);
    }
  // rows that shrink to one point
  for (const j of [0, rows]) {
    const a = P[j * W];
    if (Array.from({ length: W }, (_, i) => P[j * W + i].distanceTo(a)).every((d) => d < 1e-5)) {
      const s = V(),
        r = j ? j - 1 : 1;
      for (let i = 0; i <= cols; i++) s.add(V(n.getX(r * W + i), n.getY(r * W + i), n.getZ(r * W + i)));
      s.normalize();
      for (let i = 0; i <= cols; i++) n.setXYZ(j * W + i, s.x, s.y, s.z);
    }
  }
  // the outside has to be the outside, or its ink line is drawn on the wrong side
  {
    const q = g.attributes.position,
      c = V(),
      A = V(),
      B = V(),
      C = V();
    for (let i = 0; i < q.count; i++) c.add(V(q.getX(i), q.getY(i), q.getZ(i)));
    c.divideScalar(q.count);
    let vol = 0;
    for (let k = 0; k < idx.length; k += 3) {
      A.fromBufferAttribute(q, idx[k]).sub(c);
      B.fromBufferAttribute(q, idx[k + 1]).sub(c);
      C.fromBufferAttribute(q, idx[k + 2]).sub(c);
      vol += A.dot(B.cross(C));
    }
    if (closed ? vol < 0 : flip) {
      for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
      g.setIndex(idx);
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    }
  }
  g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 4));
  g.setAttribute('more', new THREE.Float32BufferAttribute(more, 2));
  g.setAttribute('net', new THREE.Float32BufferAttribute(net, 2));
  g.setAttribute('soft', n.clone()); // the normal that takes the light; may be made calmer than the true one
  return g;
}

// A strand swept along points: wide and thin like a leaf, its broad side away from `heart(p)`.
export function strand(
  points,
  {
    width = 0.2,
    thick = 0.4,
    heart,
    seed = 0,
    tone = 0,
    rows = 30,
    cols = 14,
    root = 0.5,
    tip = 0.8,
    sharp = 3,
    twist = 0,
    free = null,
    calm = 0.5,
    ink = 1,
    shape = null,
    cut = false,
    slant = 0,
    net = null,
    taper = 0.3,
  },
) {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'),
    O = c.getSpacedPoints(rows),
    T = O.map((p, i) =>
      V()
        .subVectors(O[Math.min(rows, i + 1)], O[Math.max(0, i - 1)])
        .normalize(),
    );
  const frames = O.map((p, i) => {
    const out = V().subVectors(p, heart(p));
    out.addScaledVector(T[i], -out.dot(T[i])).normalize();
    const side = V().crossVectors(T[i], out).normalize();
    if (twist) {
      const a = twist * (i / rows);
      const o = out.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      side.multiplyScalar(Math.cos(a)).addScaledVector(out, -Math.sin(a));
      out.copy(o);
    }
    return { out, side };
  });
  // cut: a blunt end like scissors leave it, a little slanted if wanted
  const prof = cut
    ? (t) => (root + (1 - root) * smooth(0, 0.35, t)) * (1 - taper * smooth(0.45, 1, t))
    : shape || ((t) => (root + (1 - root) * smooth(0, 0.35, t)) * Math.max(0, 1 - t ** sharp) ** tip);
  const g = sheet(rows, cols, (v, u) => {
    const i = cut ? Math.min(rows - 1, Math.round(v * rows)) : Math.round(v * rows),
      lid = cut && v === 1 ? 0 : 1,
      a = -u * TAU,
      { out, side } = frames[i],
      w = width * prof(v),
      h = Math.min(w, width) * thick,
      C = Math.cos(a),
      S = Math.sin(a),
      x = lid * (cut ? Math.sign(C) * Math.abs(C) ** 0.6 : C),
      y = lid * (cut ? Math.sign(S) * Math.abs(S) ** 0.9 : S);
    const p = O[i]
      .clone()
      .addScaledVector(T[i], cut ? slant * x * w * smooth(0.6, 1, v) : 0)
      .addScaledVector(side, x * w)
      .addScaledVector(out, y * h * (y > 0 ? 1 : 0.55));
    p.aux = [x, v, seed, tone];
    p.free = free ? free(p, v) : 0;
    if (net) p.net = net(p, v);
    p.ink = ink * smooth(0, 0.22, v) * (cut ? 1 : 0.35 + 0.65 * smooth(1, 0.75, v));
    return p;
  });
  // the light sees a mix of the strand and of the big round shape it lies on
  const p = g.attributes.position,
    n = g.attributes.normal,
    s = g.attributes.soft;
  for (let i = 0; i < p.count; i++) {
    const q = V(p.getX(i), p.getY(i), p.getZ(i)),
      big = q.clone().sub(heart(q)).normalize(),
      own = V(n.getX(i), n.getY(i), n.getZ(i));
    big
      .multiplyScalar(calm * Math.sign(own.dot(big) + 0.3 || 1))
      .addScaledVector(own, 1 - calm)
      .normalize();
    s.setXYZ(i, big.x, big.y, big.z);
  }
  return g;
}

export function merge(list) {
  const out = new THREE.BufferGeometry(),
    total = list.reduce((a, g) => a + g.attributes.position.count, 0),
    idx = [];
  for (const [k, size] of [
    ['position', 3],
    ['normal', 3],
    ['soft', 3],
    ['aux', 4],
    ['more', 2],
    ['net', 2],
    ...(list[0].attributes.seat ? [['seat', 4]] : []),
  ]) {
    const a = new Float32Array(total * size);
    let o = 0;
    for (const g of list) {
      a.set(g.attributes[k].array, o);
      o += g.attributes[k].array.length;
    }
    out.setAttribute(k, new THREE.BufferAttribute(a, size));
  }
  let o = 0;
  for (const g of list) {
    for (const i of g.index.array) idx.push(i + o);
    o += g.attributes.position.count;
  }
  out.setIndex(idx);
  return out;
}

// A piece of cloth with thickness, cut out of a surface S(u, v): aux = how far it is to the nearest side edge and to the lower edge (in units), inside or outside, and v.
export const panel = (S, o) => shape([o.u0, o.u1, o.v0, o.v1, o.rows, o.cols, o.thick], () => cloth(S, o));
function cloth(
  S,
  {
    u0 = 0,
    u1 = 1,
    v0 = 0,
    v1 = 1,
    rows = 30,
    cols = 30,
    thick = 0.03,
    net = null,
    out = null,
    end = null,
    round = false,
    dent = null,
    inked = null,
  },
) {
  const E = 1e-3,
    away = (u, v) => {
      const a = S(u + E, v).sub(S(u - E, v)),
        b = S(u, v + E).sub(S(u, Math.max(0, v - E))),
        n = a.cross(b).normalize();
      const o = out ? out(S(u, v)) : null;
      if (round) return o.normalize();
      return o && n.dot(o) < 0 ? n.negate() : n;
    };
  const wide = [];
  for (let j = 0; j <= rows; j++) {
    const v = lerp(v0, v1, j / rows);
    let l = 0,
      p = S(u0, v);
    for (let i = 1; i <= 24; i++) {
      const q = S(lerp(u0, u1, i / 24), v);
      l += q.distanceTo(p);
      p = q;
    }
    wide.push(l);
  }
  const g = sheet(rows, cols * 2, (jv, iu) => {
    const o = iu <= 0.5,
      t = o ? iu * 2 : 2 - iu * 2,
      u = lerp(u0, u1, t),
      low = end ? end(t) : v1,
      v = lerp(v0, low, jv),
      p = S(u, v),
      n = away(u, v),
      tip = Math.min(1, Math.min(t, 1 - t) * 12);
    if (!o) p.addScaledVector(n, -thick * tip);
    if (jv === 1 || jv === 0) p.addScaledVector(n, o ? -thick * 0.5 * tip : thick * 0.5 * tip);
    const w = wide[Math.round(jv * rows)],
      q = S(u, low);
    p.aux = [Math.min(t, 1 - t) * w, p.distanceTo(q), o ? 0 : 1, jv];
    if (net) p.net = net(u, v, p);
    if (dent) p.free = dent(u, v);
    if (inked) p.ink = inked(u, v);
    return p;
  });
  return g;
}
// A round cord along a path at(t), t from 0 to 1.
export function cord(at, r, { rows = 90, loop = false, cols = 8, net = null, taper = 0 } = {}) {
  const O = Array.from({ length: rows + 1 }, (_, i) => at(i / rows));
  let last = null;
  const T = O.map((_, i) =>
      V()
        .subVectors(O[loop ? (i + 1) % rows : Math.min(rows, i + 1)], O[loop ? (i - 1 + rows) % rows : Math.max(0, i - 1)])
        .normalize(),
    ),
    N = T.map((d) => {
      const z = (last || (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0))).clone();
      z.addScaledVector(d, -z.dot(d)).normalize();
      last = z;
      return z;
    });
  return sheet(rows, cols, (v, u) => {
    const i = Math.round(v * rows),
      S = V().crossVectors(T[i], N[i]),
      a = u * TAU,
      k = (typeof r === 'function' ? r(v, a) : r) * (taper ? Math.sqrt(Math.max(0.001, 1 - Math.abs(v * 2 - 1) ** taper)) : 1),
      p = O[i]
        .clone()
        .addScaledVector(N[i], Math.cos(a) * k)
        .addScaledVector(S, Math.sin(a) * k);
    p.aux = [Math.cos(a), v, 0, 0];
    p.net = net ? net(p, v) : O[i].net || [0, 0];
    return p;
  });
}
