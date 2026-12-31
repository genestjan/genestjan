// Hair and cloth that hang. Every lock is a chain of joints with weight. What draws a joint back is the pull of all the hair that hangs below it, and it is drawn from both sides, by the joint above and the one beneath: that is what a hanging string does. So a long lock swings slowly and a short one fast, without anyone setting it, a swing runs from the root to the tip and back, and nothing has to be told how it looks at rest: there all forces are in balance.
// It is worked out for the whole chain at once (a tridiagonal system, solved exactly), so it is stable however stiff it is. After that no link may get longer and nothing may go into her.
// Two kinds of friction, and they must not be mixed up: the air (`air`) holds against the room and is weak, the rubbing of hair on hair and on her (`rub`, `calm`) holds against her. One strong friction for both made hair float back as in slow motion.
// Going round her with the camera counts as her turning: the chains stay behind in the still air.
// Every bone goes to the graphics card as a turn and a shift (two points of a small picture).
import * as THREE from 'three/webgpu';
import { Fn, attribute, cross, float, int, ivec2, mix, textureLoad, vec3 } from 'three/tsl';
import { clamp, lerp, smooth } from './build.js';
import { J, LIMB, between, part, torso } from './flesh.js';
import { wear } from './settle.js';
import { VESPER } from './who.js';
import { earAt } from './head.js';

// top, seg: the height of the first point and how much deeper each next one lies; path: laid along the lock instead, by its parts
// pull: weight, in units a second squared (real hair at her size: about 90). body: how much the hair itself is stiff, counted as more hair hanging below. held: a weak spring to the place it was combed to
// air, rub, calm: the frictions (a second); calm works on bends only. own: how much the chains differ. lay: how much calmer it is where it lies on her
// wind: strength of the breath of air, pace: how fast it goes, late: how much later it reaches the tip. beside: how much a chain takes its neighbours along; pair: the two chains of one lock
// edges: how much of its half width counts as solid. hold: above this height it is fast to her. near: how close to the clothes it may come. grip, line: the fringe lies on the skull up to `line` of its length and is held there
export const NETS = {
  front: {
    cols: 24,
    segs: 9,
    path: true,
    top: 1.1,
    seg: 0.2,
    pull: 95,
    body: 0.5,
    held: 26,
    air: 2.2,
    rub: 4.4,
    calm: 0.01,
    own: 0.6,
    wind: 4.2,
    pace: 1.7,
    late: 2.2,
    grip: 5000,
    line: 0.52,
    beside: 0,
    hold: 9,
    near: 0.04,
  },
  // two chains to a lock, one at each edge, so it can turn over and its edges come one after the other
  fall: {
    cols: 32,
    segs: 12,
    path: true,
    pair: 0.4,
    top: -0.3,
    seg: 0.27,
    pull: 92,
    body: 0.35,
    held: 5,
    air: 2.3,
    rub: 2.8,
    calm: 0.01,
    own: 0.5,
    lay: 0.8,
    wind: 3.6,
    pace: 1.25,
    late: 2.6,
    beside: 0,
    hold: 9,
    near: 0.07,
    edges: 0.4,
  },
  // three layers of eleven chains, one after the other in the same net; what each layer does differently stands in BACKS
  back: {
    cols: 33,
    segs: 12,
    top: -0.1,
    seg: 0.48,
    pull: 90,
    body: 0.5,
    held: 5,
    air: 2.2,
    rub: 3.2,
    calm: 0.014,
    own: 0.45,
    lay: 0.6,
    wind: 2,
    pace: 1,
    late: 2.4,
    beside: 0.02,
    hold: -0.09,
    near: 0.1,
    edges: 0.85,
  },
  // single hairs: the lightest, the air has the most to say
  fine: {
    cols: 48,
    segs: 9,
    path: true,
    top: 1.1,
    seg: 0.2,
    pull: 70,
    body: 0.3,
    held: 14,
    air: 4,
    rub: 3,
    calm: 0.01,
    own: 0.8,
    wind: 4.2,
    pace: 1.5,
    late: 3,
    grip: 5000,
    line: 0.3,
    beside: 0,
    hold: 9,
    near: 0.05,
  },
  // the wide sleeve: rings of points from the gold band to the hem
  cuff: {
    cols: 16,
    segs: 6,
    path: true,
    top: 0,
    seg: 0.25,
    round: true,
    fix: 1,
    pull: 60,
    body: 0.25,
    held: 30,
    air: 4,
    rub: 5,
    calm: 0.02,
    own: 0,
    wind: 2.4,
    pace: 1.1,
    late: 1.5,
    beside: 0.1,
    hold: 9,
    near: 0.13,
  },
  tail: {
    cols: 28,
    segs: 10,
    top: -4.1,
    seg: 0.5,
    round: true,
    fix: 2,
    pull: 62,
    body: 0.6,
    held: 7,
    air: 3.6,
    rub: 3.2,
    calm: 0.02,
    own: 0.1,
    wind: 2.2,
    pace: 0.8,
    late: 1.8,
    beside: 0.07,
    hold: -4.45,
    near: 0.1,
  },
};
// the three layers of the back, from the outside in: the short one on top is light and quick, the long one beneath heavy and late
export const BACKS = [
  { pull: 100, air: 2.8, rub: 3.6, wind: 5.4, pace: 1.45, late: 2.6, held: 9 },
  { pull: 86, air: 2.1, rub: 3, wind: 4.2, pace: 1.02, late: 2.2, held: 5 },
  { pull: 74, air: 1.7, rub: 2.6, wind: 3.2, pace: 0.7, late: 1.8, held: 3 },
];
// the free locks from the temples: they hang in the air beside her face, so they are held on the skull only and swing by themselves
export const FREE = { held: 5, rub: 2.5, line: 0.36, wind: 5, pace: 1.35, late: 2.8 };
// where on its chain a height lies
export const down = (name, y) => {
  const o = NETS[name];
  return clamp((o.top - y) / o.seg, -0.5, o.segs);
}; // under 0: on the scalp
// at rest her head leans a little; the chains know that place as their own
export const REST = VESPER ? [0.02, 0.065, -0.025] /* her chin is up: she looks down at one */ : [0.03, -0.035, 0.03]; // more to the side made her neck look bent
// the same turn of the head the shapes get (toon.js)
const share = (y) => smooth(-1.62, -0.98, y),
  headed = (x, y, z, h, o, i) => {
    const w = share(y);
    if (!w) {
      o[i] = x;
      o[i + 1] = y;
      o[i + 2] = z;
      return;
    }
    const a = h[0] * w,
      b = h[1] * w,
      c = h[2] * w,
      qy = y + 1.1,
      qz = z + 0.1,
      X = x * Math.cos(a) + qz * Math.sin(a),
      Z = qz * Math.cos(a) - x * Math.sin(a),
      Y = qy * Math.cos(b) + Z * Math.sin(b);
    o[i] = X * Math.cos(c) - Y * Math.sin(c);
    o[i + 1] = Y * Math.cos(c) + X * Math.sin(c) - 1.1;
    o[i + 2] = Z * Math.cos(b) - qy * Math.sin(b) - 0.1;
  };

// How much hair goes along when she turns her head. It hangs from the head, so the turn runs out slowly over its whole length and not in the short neck: there every lock was bent like a wire. What lies on her goes along less. Below the neck it is carried, not levered to the other side.
const carried = (y) => smooth(-3.3, -0.5, y),
  with_ = (x, y, z, h, w, o, i) => {
    const Y = Math.max(y, -1);
    if (w < 1e-4) {
      o[i] = x;
      o[i + 1] = y;
      o[i + 2] = z;
      return;
    }
    const a = h[0] * w,
      b = h[1] * w,
      c = h[2] * w,
      qy = Y + 1.1,
      qz = z + 0.1,
      X = x * Math.cos(a) + qz * Math.sin(a),
      Z = qz * Math.cos(a) - x * Math.sin(a),
      V = qy * Math.cos(b) + Z * Math.sin(b);
    o[i] = X * Math.cos(c) - V * Math.sin(c);
    o[i + 1] = V * Math.cos(c) + X * Math.sin(c) - 1.1 + y - Y;
    o[i + 2] = Z * Math.cos(b) - qy * Math.sin(b) - 0.1;
  };
const FOLD = 0.3; // more than this beyond its bend at rest no joint is ever bent, whatever happens: a link pushed past its own turning point lay folded back on the one before and stayed so, a crumpled lock
const BOW = 0.13; // the sharpest bend from one joint to the next that a push may leave in a lock (radians)

// how far a place is from her, read from a grid
function shell() {
  const C = 0.13,
    lo = [-2.55, -9.4, -1.7],
    n = [39, 82, 27],
    D = new Float32Array(n[0] * n[1] * n[2]),
    body = torso(1),
    hand = (x, y, z) =>
      Math.min(
        Math.hypot(x - J.wrist[1].x - 0.02, (y - J.wrist[1].y + 0.45) * 0.5, z - 0.14) - 0.17,
        Math.hypot(x - J.wrist[-1].x - 0.02, (y - J.wrist[-1].y + 0.45) * 0.5, z - 0.22) - 0.17,
      ),
    ear = [earAt(0, 0), earAt(1, 0)],
    EL = ear[0].distanceToSquared(ear[1]),
    eared = (x, y, z) => {
      const a = ear[0],
        b = ear[1],
        X = Math.abs(x) - a.x,
        t = clamp((X * (b.x - a.x) + (y - a.y) * (b.y - a.y) + (z - a.z) * (b.z - a.z)) / EL);
      return Math.hypot(X - (b.x - a.x) * t, y - a.y - (b.y - a.y) * t, z - a.z - (b.z - a.z) * t) - lerp(0.13, 0.02, t);
    };
  const far = (x, y, z) => {
    let d = Math.min(body(x, y, z), between(x, y, z) - 0.02); /* no lock goes between an arm and her side */
    if (y < -1.1 && y > -4)
      d = Math.min(
        d,
        wear(x, y, z) + 0.14 * smooth(-3.4, -3.9, y),
      ); /* her jacket: known only as bare skin, locks sank into the cloth as soon as they moved */
    if (x > 0.45 && y > -3.1 && y < -1.1)
      d = Math.min(d, part.arm(1, x, y, z) - 0.21 * smooth(0.45, 0.75, x) * smooth(-3.1, -2.8, y)); /* the petals on her shoulder */
    if (y < -4.4) d = Math.min(d, part.leg(1, x, y, z), part.leg(-1, x, y, z));
    if (y < -1.2 && y > -6.6)
      d = Math.min(d, part.arm(x > 0 ? 1 : -1, x, y, z) - (x > 0 ? 0.08 * smooth(-2.7, -3, y) : 0) /* the sleeve */, hand(x, y, z));
    if (y > -1.6) d = Math.min(d, (Math.hypot(x / 0.72, (y + 0.05) / 0.92, (z + 0.02) / 0.8) - 1) * 0.76);
    if (y > -0.7 && y < 0.4) d = Math.min(d, eared(x, y, z)); /* her ears are solid: what hangs behind one stays behind it */
    return d;
  };
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[i + n[0] * (j + n[1] * k)] = far(lo[0] + i * C, lo[1] + j * C, lo[2] + k * C);
  const g = [0, 0, 0]; // the slope of the last place asked for
  const at = (x, y, z) => {
    const u = clamp((x - lo[0]) / C, 0, n[0] - 1.001),
      v = clamp((y - lo[1]) / C, 0, n[1] - 1.001),
      w = clamp((z - lo[2]) / C, 0, n[2] - 1.001),
      i = u | 0,
      j = v | 0,
      k = w | 0,
      a = u - i,
      b = v - j,
      c = w - k,
      q = i + n[0] * (j + n[1] * k),
      Y = n[0],
      Z = n[0] * n[1];
    const p00 = D[q] + (D[q + 1] - D[q]) * a,
      p10 = D[q + Y] + (D[q + Y + 1] - D[q + Y]) * a,
      p01 = D[q + Z] + (D[q + Z + 1] - D[q + Z]) * a,
      p11 = D[q + Y + Z] + (D[q + Y + Z + 1] - D[q + Y + Z]) * a,
      r0 = p00 + (p10 - p00) * b,
      r1 = p01 + (p11 - p01) * b;
    g[0] =
      ((D[q + 1] - D[q]) * (1 - b) + (D[q + Y + 1] - D[q + Y]) * b) * (1 - c) +
      ((D[q + Z + 1] - D[q + Z]) * (1 - b) + (D[q + Y + Z + 1] - D[q + Y + Z]) * b) * c;
    g[1] = (p10 - p00) * (1 - c) + (p11 - p01) * c;
    g[2] = r1 - r0;
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    g[0] /= l;
    g[1] /= l;
    g[2] /= l;
    return r0 + (r1 - r0) * c;
  };
  return { at, g };
}

export function createCloth() {
  const nets = {};
  let body = null,
    touch = null;
  // ---- Who makes room for whom. From the inside out: her body and clothes, her hair, her ears, earrings and the pin, her hands. The outer one always lies on the inner one, and it is made so by place, not by paint:
  // solids: her raised arm and hand as round bones. Hair they come over is pressed toward her until it lies under them; it can never slip to the outside. cover(): how far out the hair reaches at a place; earrings (drops.js) and hands (mood.js) stay beyond that.
  let solids = [],
    during = 1;
  const THICK = { front: 0.1, fall: 0.11, back: 0.12, fine: 0.01, cuff: 0, tail: 0 };
  const solid = (list) => {
    solids = list.map((c, i) => {
      const w = solids[i];
      return { ...c, a0: w ? w.a : c.a, b0: w ? w.b : c.b };
    });
  };
  const press = [0, 0];
  function yields(x, y, z, w, thick) {
    press[0] = press[1] = 0;
    let hit = false;
    for (const c of solids) {
      const t0 = 1 - during,
        ax = c.a0.x * t0 + c.a.x * during,
        ay = c.a0.y * t0 + c.a.y * during,
        az = c.a0.z * t0 + c.a.z * during,
        bx = c.b0.x * t0 + c.b.x * during,
        by = c.b0.y * t0 + c.b.y * during,
        bz = c.b0.z * t0 + c.b.z * during,
        most = Math.max(c.ra, c.rb) + 0.02;
      if (y > Math.max(ay, by) + most || y < Math.min(ay, by) - most) continue;
      const mx = (ax + bx) / 2,
        mz = (az + bz) / 2 + 0.1,
        l = Math.hypot(mx, mz) || 1,
        ox = mx / l,
        oz = mz / l,
        sa = ax * oz - az * ox,
        sb = bx * oz - bz * ox,
        sp = x * oz - z * ox,
        ds = sb - sa,
        dy = by - ay,
        t = clamp(((sp - sa) * ds + (y - ay) * dy) / (ds * ds + dy * dy + 1e-9)),
        r = c.ra + (c.rb - c.ra) * t,
        lat = Math.hypot(sp - sa - ds * t, y - ay - dy * t),
        reach = r + w;
      if (lat >= reach) continue;
      const out = (ax + (bx - ax) * t) * ox + (az + (bz - az) * t) * oz,
        k = Math.sqrt(1 - (lat / reach) ** 2),
        d = x * ox + z * oz - (out - (r + thick) * Math.min(1, k * 1.6));
      if (d > 0) {
        const e = Math.min(d, 0.09);
        x -= ox * e;
        z -= oz * e;
        press[0] -= ox * e;
        press[1] -= oz * e;
        hit = true;
      }
    }
    return hit;
  }
  function cover(x, y, z, r, ox, oz) {
    let most = -9;
    for (const name of ['front', 'fall', 'back']) {
      const o = nets[name];
      if (!o.p) continue;
      const { p, R, used, wide } = o,
        T = THICK[name];
      for (let i = 0; i < used; i++) {
        const w = wide[i] * (name === 'fall' ? 1.4 : 1) + r;
        for (let j = 0; j < R - 1; j++) {
          const a = (i * R + j) * 3,
            b = a + 3,
            y0 = p[a + 1],
            y1 = p[b + 1];
          if (y > y0 + (j ? 0 : 0.05) || y < y1 - (j === R - 2 ? r : 0)) continue;
          const f = clamp((y0 - y) / (y0 - y1 || 1e-6)),
            px = p[a] + (p[b] - p[a]) * f,
            pz = p[a + 2] + (p[b + 2] - p[a + 2]) * f,
            lat = Math.abs((x - px) * oz - (z - pz) * ox);
          if (lat >= w) continue;
          const h = px * ox + pz * oz + T * Math.sqrt(1 - (lat / w) ** 2);
          if (h > most) most = h;
        }
      }
    }
    return most;
  }
  for (const [name, o] of Object.entries(NETS)) {
    const data = new Float32Array(o.cols * (o.segs + 1) * 8),
      map = new THREE.DataTexture(data, o.cols, (o.segs + 1) * 2, THREE.RGBAFormat, THREE.FloatType);
    for (let k = 0; k < o.cols * (o.segs + 1); k++) data[(k + ((k / o.cols) | 0) * o.cols) * 4 + 3] = 1;
    map.needsUpdate = true;
    nets[name] = { ...o, data, map };
  }
  // A place moved by its bones (the first row is the scalp): the two nearest along the chain, and between two chains for cloth (many: true). net: which chain, and how far down it
  const bend = (name, p, { many = false, net = attribute('net', 'vec2') } = {}) => {
    const o = nets[name];
    return Fn(() => {
      const P = vec3(p).toVar(),
        s = net.y.add(0.5).clamp(0, o.segs).toVar(),
        j = s.floor().toVar(),
        f = s.sub(j).toVar(),
        k = j.add(1).min(o.segs).toVar();
      const one = (c, r) => {
          const q = textureLoad(o.map, ivec2(int(c), int(r.mul(2)))),
            t = textureLoad(o.map, ivec2(int(c), int(r.mul(2).add(1))));
          return P.add(cross(q.xyz, cross(q.xyz, P).add(P.mul(q.w))).mul(2)).add(t.xyz);
        },
        chain = (c) => mix(one(c, j), one(c, k), f);
      if (!many) return chain(net.x.add(0.5).floor());
      const c = net.x.floor().toVar(),
        d = net.x.sub(c),
        e = o.round ? c.add(1).mod(o.cols) : c.add(1).min(o.cols - 1);
      return mix(chain(o.round ? c.mod(o.cols) : c), chain(e), d);
    })();
  };
  // home(col, y): the place in the middle of a lock at a height (path: at a part of its length)
  // firm: how many times stiffer single chains are than the rest. wide: half the width of what hangs on each chain, so that locks know where they lie on each other
  // used: how many of the chains there are at the moment. per: measures of single chains that differ from those of the net; row: chains of the same row take each other along
  function hang(name, home, { firm = [], used = NETS[name].cols, wide = [], per = [] } = {}) {
    touch = null;
    body ||= shell();
    const o = nets[name],
      { cols, segs } = o,
      R = segs + 1,
      n = cols * R,
      H = (o.home = new Float64Array(n * 3)),
      G = (o.goes = new Float64Array(n)),
      own = (o.own2 = new Float64Array(n * 3)),
      rest = (o.rest = new Float64Array(n * 3)),
      len = (o.len = new Float64Array(n)),
      min = (o.min = new Float64Array(n)),
      fast = (o.fast = new Uint8Array(n)),
      rim = (o.rim = o.edges ? new Float64Array(n * 2) : null),
      on = (o.on = new Float64Array(n));
    o.per = Array.from({ length: cols }, (_, i) => ({
      row: 0,
      ...Object.fromEntries(['seg', 'pull', 'body', 'held', 'air', 'rub', 'calm', 'wind', 'pace', 'late', 'lay', 'line'].map((k) => [k, o[k] ?? 0])),
      ...per[i],
    }));
    for (let i = 0; i < cols; i++) {
      const y0 = i * R;
      for (let j = 0; j < R; j++) {
        const p = home(i, o.path ? j / segs : o.top - j * o.per[i].seg),
          k = y0 + j;
        H.set([p.x, p.y, p.z], k * 3);
        G[k] =
          name === 'tail' || name === 'cuff' ? 0 : carried(p.y) * (1 - 0.45 * smooth(-1.1, -1.7, p.y) * smooth(0.3, 0.1, body.at(p.x, p.y, p.z)));
      }
      for (let t = 0; t < 6; t++)
        for (let j = 1, b = G[y0]; j < R; j++) {
          const k = y0 + j,
            g = G[k];
          G[k] = (b + 2 * g + (j < R - 1 ? G[k + 1] : g)) / 4;
          b = g;
        }
    }
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < R; j++) {
        const k = i * R + j,
          y = o.top - j * o.per[i].seg,
          p = { x: H[k * 3], y: H[k * 3 + 1], z: H[k * 3 + 2] };
        with_(p.x, p.y, p.z, REST, G[k], rest, k * 3);
        headed(p.x, p.y, p.z, REST, own, k * 3);
        fast[k] = j < (o.fix || 1) || (!o.path && y > o.hold) ? 1 : 0;
        const a = k * 3,
          gap = body.at(rest[a], rest[a + 1], rest[a + 2]);
        min[k] = Math.max(Math.min(gap - 0.01, o.near), o.edges && p.y < -1.3 && p.y > -3.4 ? 0.015 : -9);
        on[k] =
          smooth(0.2, 0.08, gap) * (p.y < -1.2 ? smooth(-2.5, -1.9, p.y) : 0); /* its weight holds it on the shoulder; on the chest it is free */
        if (rim)
          for (const e of [0, 1]) {
            const w = (e ? 1 : -1) * o.edges * (wide[i] ?? wide[0] ?? 0.1),
              l = Math.hypot(rest[a], rest[a + 2] + 0.1) || 1;
            rim[k * 2 + e] = Math.min(
              body.at(rest[a] + (w * (rest[a + 2] + 0.1)) / l, rest[a + 1], rest[a + 2] - (w * rest[a]) / l) - 0.01,
              o.near * 0.7,
            );
          }
        if (rim && p.y < -1.3) for (const e of [0, 1]) rim[k * 2 + e] = p.y > -3.6 ? Math.max(rim[k * 2 + e], -0.02) : -9;
        /* only where shoulders and jacket are: further down, between arm and hip, there is no room for both edges and they trembled */ if (j)
          len[k] = Math.hypot(rest[a] - rest[a - 3], rest[a + 1] - rest[a - 2], rest[a + 2] - rest[a - 1]);
      }
    Object.assign(o, {
      R,
      used,
      wide: Float64Array.from({ length: cols }, (_, i) => wide[i] ?? wide[0] ?? 0.1),
      p: rest.slice(),
      q: rest.slice(),
      now: rest.slice(),
      vary: Float64Array.from({ length: cols }, (_, i) => Math.sin((i + 1) * 12.9898) * 0.5 + 0.5),
    });
    const turnOf = (o.turnOf = new Float64Array(n));
    for (let i = 0; i < cols; i++)
      for (let j = 1; j < R; j++) {
        const a = (i * R + j) * 3;
        let c = 1;
        if (j > 1) {
          const u = [0, 1, 2].map((m) => rest[a - 3 + m] - rest[a - 6 + m]),
            v = [0, 1, 2].map((m) => rest[a + m] - rest[a - 3 + m]);
          c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
        }
        turnOf[i * R + j] = Math.cos(
          Math.min(3, Math.acos(Math.max(-1, Math.min(1, c))) + (name === 'tail' || name === 'cuff' ? 1.2 : FOLD * (j > 1 ? 1 : 1.6))),
        );
      }
    // the system of every chain is the same in every step, so it is taken apart once: low and up beside the diagonal, inv on it
    const h = STEP,
      K = (o.K = new Float64Array(n)),
      A = (o.A = new Float64Array(n)),
      B = (o.B = new Float64Array(n)),
      up = (o.up = new Float64Array(n)),
      inv = (o.inv = new Float64Array(n)),
      rub = (o.rubs = new Float64Array(n));
    for (let i = 0; i < cols; i++) {
      const c = o.per[i],
        f = (firm[i] ?? 1) * (1 + o.own * (o.vary[i] - 0.5));
      let W = 0;
      for (let j = segs; j > 0; j--) {
        const k = i * R + j,
          l = len[k] || 1e-3;
        W += l;
        K[k] = Math.min(4e4, (c.pull * f * (W - l / 2 + c.body)) / (l * l));
      }
      for (let j = 1, before = 0; j < R; j++) {
        const k = i * R + j,
          v = j / segs,
          next = j < segs ? K[k + 1] : 0,
          soft = h * h + h * c.calm,
          hold = c.held * f + 50 * c.lay * on[k] + (o.grip || 0) * (c.line ? 1 - smooth(c.line - 0.2, c.line + 0.1, v) : 0);
        rub[k] = c.rub + 14 * c.lay * on[k] + (o.grip ? 40 * (1 - smooth(c.line - 0.2, c.line + 0.1, v)) : 0);
        if (fast[k]) {
          up[k] = 0;
          inv[k] = 1;
          continue;
        }
        const low = fast[k - 1] ? 0 : -soft * K[k],
          d = 1 + h * (c.air + rub[k]) + h * h * hold + soft * (K[k] + next);
        A[k] = low;
        B[k] = -soft * next;
        const m = 1 / (d - low * up[k - 1]);
        inv[k] = m;
        up[k] = B[k] * m;
      }
    }
    send(o, REST);
  }
  const SWUNG = { front: 1, back: 1, fall: 1, tail: 1, fine: 1 },
    STEP = 1 / 120,
    head = [...REST];
  let left = 0,
    time = 0,
    was = null,
    spin = 0,
    lean = 0,
    stood = false;
  const E0 = new Float64Array(3 * 16),
    Y0 = new Float64Array(3 * 16),
    AT = [0, 0, 0];
  function step(o, turn, dx, breeze) {
    const T = THICK[Object.keys(nets).find((k) => nets[k] === o)],
      { used: cols, R, p, q, home, own2, goes, now, fast, len, min, rim, edges, wide, vary, beside, K, A, up, inv, rubs } = o,
      h = STEP,
      h2 = h * h,
      s = Math.sin(-turn),
      c = Math.cos(-turn);
    for (let i = 0; i < cols; i++) {
      const { air, calm, wind, pace, late } = o.per[i],
        r0 = i * R,
        f = vary[i],
        a1 = 1 + h * air,
        hc = h * calm;
      for (let j = 0; j < R; j++) {
        const a = (r0 + j) * 3;
        for (let m = 0; m < 3; m++) E0[j * 3 + m] = p[a + m] - now[a + m];
        with_(home[a], home[a + 1], home[a + 2], head, goes[r0 + j], now, a);
      }
      // what is known: where the joint was, how fast it went, the rubbing, a breath of air. She turns, the hair does not: seen from her it moves the other way
      for (let j = 0; j < R; j++) {
        const k = r0 + j,
          a = k * 3,
          e = j * 3;
        if (fast[k]) {
          for (let m = 0; m < 3; m++) {
            p[a + m] = q[a + m] = now[a + m];
            Y0[e + m] = 0;
          }
          continue;
        }
        const x0 = p[a] - dx,
          z0 = p[a + 2] + 0.1,
          x1 = x0 * c + z0 * s,
          z1 = z0 * c - x0 * s - 0.1,
          u0 = q[a] - dx,
          v0 = q[a + 2] + 0.1,
          u1 = u0 * c + v0 * s,
          v1 = v0 * c - u0 * s - 0.1,
          y1 = p[a + 1],
          v = j / (R - 1),
          rb = h * rubs[k];
        const blow =
            wind *
            v *
            (breeze * (0.55 + 0.45 * Math.sin(time * pace - v * late + i * 0.5)) +
              0.45 * Math.sin(time * pace * 0.62 - v * late * 0.8 + i * 0.9 + f * 4)),
          side = wind * v * 0.45 * Math.sin(time * pace * 0.81 - v * late + i * 1.3 + f * 6),
          bx = h2 * blow,
          bz = h2 * (side - blow * 0.35),
          kd = hc * K[k],
          kn = j < R - 1 ? hc * K[k + 1] : 0;
        for (let m = 0; m < 3; m++) {
          const old = m === 0 ? x1 : m === 1 ? y1 : z1,
            was0 = m === 0 ? u1 : m === 1 ? q[a + 1] : v1,
            stiff = kd * (E0[e + m] - E0[e - 3 + m]) + (kn ? kn * (E0[e + m] - E0[e + 3 + m]) : 0),
            d = (old - now[a + m]) * a1 + (old - was0) + rb * E0[e + m] + stiff + (m === 0 ? bx : m === 2 ? bz : 0);
          Y0[e + m] = (d - A[k] * Y0[e - 3 + m]) * inv[k];
        }
        q[a] = x1;
        q[a + 1] = y1;
        q[a + 2] = z1;
      }
      for (let j = R - 2; j > 0; j--)
        if (!fast[r0 + j]) {
          const u = up[r0 + j],
            e = j * 3;
          Y0[e] -= u * Y0[e + 3];
          Y0[e + 1] -= u * Y0[e + 4];
          Y0[e + 2] -= u * Y0[e + 5];
        }
      // A string has no stiffness of its own: pushed at one place it stood there in a corner. Hair bends in a bow, so whatever pushes one joint takes the ones beside it along.
      for (let it = 0; it < 3; it++)
        for (let j = 1; j < R - 1; j++) {
          const k = r0 + j;
          if (fast[k]) continue;
          const e = j * 3,
            cx = Y0[e - 3] - 2 * Y0[e] + Y0[e + 3],
            cy = Y0[e - 2] - 2 * Y0[e + 1] + Y0[e + 4],
            cz = Y0[e - 1] - 2 * Y0[e + 2] + Y0[e + 5],
            l = Math.sqrt(cx * cx + cy * cy + cz * cz),
            most = BOW * len[k];
          if (l <= most) continue;
          const f = (1 - most / l) * 0.2,
            held = fast[k - 1];
          for (let m = 0; m < 3; m++) {
            const c = (m === 0 ? cx : m === 1 ? cy : cz) * f;
            Y0[e + m] += c;
            q[k * 3 + m] += c;
            if (!held) {
              Y0[e - 3 + m] -= c * 0.5;
              q[k * 3 - 3 + m] -= c * 0.5;
            }
            Y0[e + 3 + m] -= c * 0.5;
            q[k * 3 + 3 + m] -= c * 0.5;
          }
        }
      // no link gets longer, and what it may touch is known for the head at rest: the head has moved, and the hair on it with it
      for (let j = 1; j < R; j++) {
        const k = r0 + j,
          a = k * 3,
          e = j * 3;
        if (fast[k]) continue;
        const l = len[k];
        let ox = 0,
          oy = 0,
          oz = 0;
        if (home[a + 1] > -1.62) {
          headed(home[a], home[a + 1], home[a + 2], head, AT, 0);
          ox = AT[0] - own2[a];
          oy = AT[1] - own2[a + 1];
          oz = AT[2] - own2[a + 2];
        }
        let x = now[a] + Y0[e],
          y = now[a + 1] + Y0[e + 1],
          z = now[a + 2] + Y0[e + 2],
          sx = 0,
          sy = 0,
          sz = 0;
        for (let it = 0; it < 2; it++) {
          if (T && solids.length && yields(x, y, z, wide[i], T)) {
            x += press[0];
            z += press[1];
            sx += press[0];
            sz += press[1];
          }
          const gap = body.at(x - ox, y - oy, z - oz);
          if (gap < min[k]) {
            const w = min[k] - gap,
              g = body.g;
            x += g[0] * w;
            y += g[1] * w;
            z += g[2] * w;
            sx += g[0] * w;
            sy += g[1] * w;
            sz += g[2] * w;
          }
          // a lock is broad: its two edges must stay outside as well, or they cut into the shoulder while its middle passes beside it
          if (rim && gap < 0.5) {
            const l = Math.hypot(x, z + 0.1) || 1,
              wx = (edges * wide[i] * (z + 0.1)) / l,
              wz = (-edges * wide[i] * x) / l;
            for (let e = 0; e < 2; e++) {
              const s1 = e ? 1 : -1,
                d1 = body.at(x - ox + s1 * wx, y - oy, z - oz + s1 * wz),
                m1 = rim[k * 2 + e];
              if (d1 < m1) {
                const w = m1 - d1,
                  g = body.g;
                x += g[0] * w;
                y += g[1] * w;
                z += g[2] * w;
                sx += g[0] * w;
                sy += g[1] * w;
                sz += g[2] * w;
              }
            }
          }
          const ax = x - p[a - 3],
            ay = y - p[a - 2],
            az = z - p[a - 1],
            w = l / (Math.hypot(ax, ay, az) || 1e-6);
          x = p[a - 3] + ax * w;
          y = p[a - 2] + ay * w;
          z = p[a - 1] + az * w;
        }
        p[a] = x;
        p[a + 1] = y;
        p[a + 2] = z;
        // pushed off her it does not spring, and what leans on her stands quite still: all speed to and from the place it touches is gone
        const s2 = sx * sx + sy * sy + sz * sz;
        if (s2 > 1e-14) {
          const f = ((x - q[a]) * sx + (y - q[a + 1]) * sy + (z - q[a + 2]) * sz) / s2;
          q[a] += sx * f;
          q[a + 1] += sy * f;
          q[a + 2] += sz * f;
        }
      }
    }
    // the two chains of a lock, and locks side by side
    for (let i = 0; i < cols; i++) {
      const e = i + 1 < cols ? i + 1 : o.round ? 0 : -1;
      if (e < 0 || o.per[i].row !== o.per[e].row) continue;
      const k = o.pair ? (i % 2 ? 0 : o.pair) : beside;
      if (!k) continue;
      for (let j = 1; j < R; j++) {
        if (fast[i * R + j]) continue;
        const a = (i * R + j) * 3,
          b = (e * R + j) * 3;
        for (let m = 0; m < 3; m++) {
          const d = (p[a + m] - now[a + m] - p[b + m] + now[b + m]) * k;
          p[a + m] -= d;
          q[a + m] -= d;
          p[b + m] += d;
          q[b + m] += d;
        }
      }
    }
  }
  // ---- Locks lie on each other and do not go through one another. How they lie is taken from the hair at rest: for every joint the locks beside and beneath it, and on which side of it. While it moves an upper lock may lift off, but not sink into the lower one, and two that lie side by side may not slide into each other.
  // Kept from the beginning on, not only once they touch: so nothing ever has to jump back out.
  function meet() {
    touch = [];
    const name = Object.keys(nets).filter((n) => nets[n].p),
      r = [0, 0, 0],
      q = [0, 0, 0],
      sub = (o, a, b, z) => {
        for (let m = 0; m < 3; m++) z[m] = o.rest[a + m] - o.rest[b + m];
        return z;
      },
      u = [0, 0, 0],
      v = [0, 0, 0];
    for (const an of name)
      for (const bn of name) {
        if (an === 'tail' || an === 'cuff' || bn === 'cuff' || bn === 'fine' || (bn === 'tail' && an === 'front')) continue;
        const A = nets[an],
          B = nets[bn];
        for (let i = 0; i < A.used; i++)
          for (let e = 0; e < B.used; e++) {
            if (A === B && (an === 'fall' ? i >> 1 === e >> 1 : i === e || (an === 'back' && A.per[i].row === A.per[e].row))) continue;
            for (let j = 1; j < A.R; j++) {
              const a = (i * A.R + j) * 3;
              if (A.fast[a / 3] || (an === 'fine' && j < 3)) continue;
              let best = 0.5,
                at = -1,
                part = 0;
              for (let k = 0; k < B.R - 1; k++) {
                const b = (e * B.R + k) * 3;
                sub(B, b + 3, b, u);
                for (let m = 0; m < 3; m++) v[m] = A.rest[a + m] - B.rest[b + m];
                const f0 = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1),
                  f = clamp(f0);
                if (k === B.R - 2 && f0 > 1.3) continue;
                const d = Math.hypot(v[0] - u[0] * f, v[1] - u[1] * f, v[2] - u[2] * f);
                if (d < best) {
                  best = d;
                  at = k;
                  part = f;
                  for (let m = 0; m < 3; m++) r[m] = v[m] - u[m] * f;
                }
              }
              if (at < 0) continue;
              const x = A.rest[a],
                y = A.rest[a + 1],
                z = A.rest[a + 2] + 0.1;
              sub(A, a, a - 3, u);
              const lu = Math.hypot(...u) || 1;
              for (let m = 0; m < 3; m++) u[m] /= lu;
              const n = [x, Math.max(0, y) * 0.9, z],
                du = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
              for (let m = 0; m < 3; m++) n[m] -= du * u[m];
              const ln = Math.hypot(...n) || 1;
              for (let m = 0; m < 3; m++) n[m] /= ln;
              q[0] = n[1] * u[2] - n[2] * u[1];
              q[1] = n[2] * u[0] - n[0] * u[2];
              q[2] = n[0] * u[1] - n[1] * u[0];
              const up = r[0] * n[0] + r[1] * n[1] + r[2] * n[2],
                side = r[0] * q[0] + r[1] * q[1] + r[2] * q[2],
                both = A.wide[i] + B.wide[e];
              if (Math.abs(side) > both + 0.08) continue;
              const over = Math.abs(up) >= 0.02,
                s = Math.sign(over ? up : side) || 1,
                w = over ? n : q,
                b = e * B.R + at,
                wa = an === 'fine' && bn !== 'fine' ? 1 : bn === 'tail' ? 1 : 0.5,
                wb = 1 - wa,
                b0 = B.fast[b] ? 0 : 1 - part,
                b1 = B.fast[b + 1] ? 0 : part,
                bb = b0 * b0 + b1 * b1;
              touch.push({
                firm: an === 'fine' ? 0.3 : 0.55,
                A,
                B,
                a,
                b: b * 3,
                f: part,
                x: w[0] * s,
                y: w[1] * s,
                z: w[2] * s,
                over,
                room: over ? Math.max(0.004, Math.abs(up) - 0.05) : Math.max(0, Math.abs(side) - both) + 0.3 * Math.min(A.wide[i], B.wide[e]),
                wa: bb > 0.05 ? wa : 1,
                w0: bb > 0.05 ? (wb * b0) / bb : 0,
                w1: bb > 0.05 ? (wb * b1) / bb : 0,
              });
            }
          }
      }
  }
  const sunk = (c) => {
    const { A, B, a, b, f } = c,
      m = (k) => A.p[a + k] - A.now[a + k] - (B.p[b + k] - B.now[b + k]) * (1 - f) - (B.p[b + 3 + k] - B.now[b + 3 + k]) * f;
    return -c.room - (m(0) * c.x + m(1) * c.y + m(2) * c.z);
  };
  function keepApart() {
    for (const c of touch) {
      const d = sunk(c) * c.firm;
      if (d <= 0) continue;
      const { A, B, a, b } = c,
        D = [c.x * d, c.y * d, c.z * d];
      // the speed toward each other goes, nothing springs
      for (let m = 0; m < 3; m++) {
        const s = D[m];
        A.p[a + m] += s * c.wa;
        A.q[a + m] += s * c.wa * 0.85;
        if (c.w0) {
          B.p[b + m] -= s * c.w0;
          B.q[b + m] -= s * c.w0 * 0.85;
        }
        if (c.w1) {
          B.p[b + 3 + m] -= s * c.w1;
          B.q[b + 3 + m] -= s * c.w1 * 0.85;
        }
      }
    }
  }
  // The last word on every step: each link is as long as it is, and bent against the one before it by no more than it may be. Whatever pushed it, no lock is ever folded, pinched or crumpled
  function unfold(o) {
    const { used, R, p, q, now, fast, len, turnOf } = o;
    for (let i = 0; i < used; i++)
      for (let j = 1; j < R; j++) {
        const k = i * R + j,
          a = k * 3;
        if (fast[k]) continue;
        const P = j > 1 ? p : now,
          i0 = j > 1 ? a - 3 : a,
          i1 = i0 - 3,
          x = p[a],
          y = p[a + 1],
          z = p[a + 2],
          l = len[k];
        let ux = P[i0] - P[i1],
          uy = P[i0 + 1] - P[i1 + 1],
          uz = P[i0 + 2] - P[i1 + 2],
          dx = x - p[a - 3],
          dy = y - p[a - 2],
          dz = z - p[a - 1];
        const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1,
          ld = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1,
          c = (ux * dx + uy * dy + uz * dz) / (lu * ld),
          most = turnOf[k];
        if (c < most) {
          ux /= lu;
          uy /= lu;
          uz /= lu;
          let vx = dx - ux * c * ld,
            vy = dy - uy * c * ld,
            vz = dz - uz * c * ld,
            lv = Math.hypot(vx, vy, vz);
          if (lv < 0.05 * ld) {
            vx = now[a] - now[a - 3];
            vy = now[a + 1] - now[a - 2];
            vz = now[a + 2] - now[a - 1];
            const w = vx * ux + vy * uy + vz * uz;
            vx -= w * ux;
            vy -= w * uy;
            vz -= w * uz;
            lv = Math.hypot(vx, vy, vz) || 1;
          }
          const s = Math.sqrt(1 - most * most) / lv;
          dx = ux * most + vx * s;
          dy = uy * most + vy * s;
          dz = uz * most + vz * s;
        } else if (Math.abs(ld - l) < 1e-3 * l) continue;
        else {
          dx /= ld;
          dy /= ld;
          dz /= ld;
        }
        p[a] = p[a - 3] + dx * l;
        p[a + 1] = p[a - 2] + dy * l;
        p[a + 2] = p[a - 1] + dz * l;
        q[a] += (p[a] - x) * 0.9;
        q[a + 1] += (p[a + 1] - y) * 0.9;
        q[a + 2] += (p[a + 2] - z) * 0.9;
      }
  }
  const Q = new THREE.Quaternion(),
    A = new THREE.Quaternion(),
    E = new THREE.Euler(0, 0, 0, 'ZXY'),
    T = new THREE.Vector3();
  // The steps are 120 a second, the pictures may be more: what is seen lies between the last two steps. Shown as it came out of the step, the hair stood still in every second picture while she turned.
  let share = 1;
  const seen = { h: [...REST], was: [...REST] },
    keepWas = () => {
      seen.was.splice(0, 3, ...head);
      for (const o of live()) {
        (o.p0 ||= new o.p.constructor(o.p.length)).set(o.p);
        (o.now0 ||= new o.now.constructor(o.now.length)).set(o.now);
      }
    };
  function seenAt(o) {
    if (share >= 1 || !o.p0) return [o.p, o.now];
    const P = (o.p1 ||= new o.p.constructor(o.p.length)),
      N = (o.now1 ||= new o.now.constructor(o.now.length)),
      { p, now, p0, now0 } = o;
    for (let i = 0; i < p.length; i++) {
      P[i] = p0[i] + (p[i] - p0[i]) * share;
      N[i] = now0[i] + (now[i] - now0[i]) * share;
    }
    return [P, N];
  }
  function send(o, h) {
    const { cols, segs, R, home, data, goes } = o,
      [p, now] = seenAt(o);
    for (let i = 0; i < o.used; i++) {
      const a = i * R * 3,
        w = goes[i * R];
      Q.identity();
      if (w) Q.setFromEuler(E.set(-h[1] * w, h[0] * w, h[2] * w));
      T.set(home[a], home[a + 1], home[a + 2]).applyQuaternion(Q);
      const d = i * 4,
        e = d + cols * 4;
      data[d] = Q.x;
      data[d + 1] = Q.y;
      data[d + 2] = Q.z;
      data[d + 3] = Q.w;
      data[e] = now[a] - T.x;
      data[e + 1] = now[a + 1] - T.y;
      data[e + 2] = now[a + 2] - T.z;
    }
    for (let i = 0; i < o.used; i++)
      for (let j = 0; j < segs; j++) {
        const a = (i * R + j) * 3,
          b = a + 3,
          w = (goes[i * R + j] + goes[i * R + j + 1]) / 2;
        Q.identity();
        if (w) Q.setFromEuler(E.set(-h[1] * w, h[0] * w, h[2] * w));
        T.set(home[b] - home[a], home[b + 1] - home[a + 1], home[b + 2] - home[a + 2]).applyQuaternion(Q);
        const ux = T.x,
          uy = T.y,
          uz = T.z,
          vx = p[b] - p[a],
          vy = p[b + 1] - p[a + 1],
          vz = p[b + 2] - p[a + 2],
          l = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz));
        A.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, l + ux * vx + uy * vy + uz * vz)
          .normalize()
          .multiply(Q);
        T.set(home[a], home[a + 1], home[a + 2]).applyQuaternion(A);
        const d = ((j + 1) * 2 * cols + i) * 4,
          e = d + cols * 4;
        data[d] = A.x;
        data[d + 1] = A.y;
        data[d + 2] = A.z;
        data[d + 3] = A.w;
        data[e] = p[a] - T.x;
        data[e + 1] = p[a + 1] - T.y;
        data[e + 2] = p[a + 2] - T.z;
      }
    o.map.needsUpdate = true;
  }
  const live = () => Object.values(nets).filter((o) => o.p),
    calm = () => {
      for (const o of live()) {
        o.p.set(o.rest);
        o.q.set(o.rest);
        o.now.set(o.rest);
      }
    };
  // for the tools: how far every net is from its place at most, and how fast
  const reach = () =>
    Object.fromEntries(
      Object.entries(nets)
        .filter(([, o]) => o.p)
        .map(([name, o]) => {
          let m = 0,
            v = 0;
          for (let a = 0; a < o.p.length; a += 3) {
            m = Math.max(m, Math.hypot(o.p[a] - o.now[a], o.p[a + 1] - o.now[a + 1], o.p[a + 2] - o.now[a + 2]));
            v = Math.max(v, Math.hypot(o.p[a] - o.q[a], o.p[a + 1] - o.q[a + 1], o.p[a + 2] - o.q[a + 2]) / STEP);
          }
          return [name, [+m.toFixed(2), +v.toFixed(2)]];
        }),
    );
  const contacts = () => {
    if (!touch) meet();
    return touch.filter((c) => c.over).map((c) => Math.max(0, sunk(c)));
  };
  const lively = () =>
    live().some((o) => {
      for (let a = 0; a < o.p.length; a += 3) if ((o.p[a] - o.q[a]) ** 2 + (o.p[a + 2] - o.q[a + 2]) ** 2 > 2e-5) return true;
      return false;
    });
  // yaw: how far she has turned; turn: her head; drift: her weight going from one foot to the other
  // a place as it is seen when nothing moves
  const posed = (p) => {
    const o = [0, 0, 0];
    headed(p.x, p.y, p.z, REST, o, 0);
    return p.set(...o);
  };
  return {
    bend,
    nets,
    hang,
    solid,
    cover,
    floor: (x, y, z) => {
      body ||= shell();
      return body.at(x, y, z);
    },
    get spin() {
      return spin;
    },
    posed,
    lively,
    reach,
    contacts,
    free: false,
    sway: 1 /* how far her hair flies when she is turned: 0 not at all, 1 as built */,
    update(dt, yaw, turn, drift, still) {
      if (still) {
        calm();
        head.splice(0, 3, ...REST);
        was = yaw;
        spin = 0;
        left = 0;
        stood = true;
        share = 1;
        for (const o of live()) send(o, head);
        return;
      }
      if (was === null || stood) {
        was = yaw;
        for (let i = 0; i < 30; i++) for (const o of live()) step(o, 0, 0, 0);
        stood = false;
      }
      /* locks that lean on her come to lie on the clothes before anyone sees them */ if (dt <= 0) return;
      const goal = 2.6 * Math.tanh(((yaw - was) / dt) * 0.22);
      was = yaw;
      left = Math.min(left + dt, 0.05);
      const n = Math.floor(left / STEP),
        h0 = [...head],
        l0 = lean;
      const show = () => {
        share = clamp(left / STEP);
        for (let a = 0; a < 3; a++) seen.h[a] = lerp(seen.was[a], head[a], share);
        for (const o of live()) send(o, seen.h);
      };
      if (!n) return show();
      left -= n * STEP;
      const gust = 0.3 + 1.2 * Math.max(0, Math.sin(time * 0.37) * 0.6 + Math.sin(time * 0.23 + 1.3) * 0.5) ** 1.6;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        if (i === n) keepWas();
        time += STEP;
        spin += (goal - spin) * (1 - Math.exp(-STEP * 16));
        for (let a = 0; a < 3; a++) head[a] = lerp(h0[a], turn[a], t);
        const x = lerp(l0, drift, t);
        during = t;
        for (const [name, o] of Object.entries(nets))
          if (o.p) {
            const k = SWUNG[name] ? this.sway : 1;
            step(o, spin * STEP * k, (x - lean) * k, gust);
          }
        if (!touch) meet();
        if (!this.free) keepApart();
        for (const name of ['front', 'fall', 'back', 'fine']) if (nets[name].p) unfold(nets[name]);
        lean = x;
      }
      show();
    },
  };
}
