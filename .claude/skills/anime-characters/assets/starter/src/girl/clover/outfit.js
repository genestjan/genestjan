// What she wears: a wanderer who works with the wind. A dark teal suit with bare shoulders, a short ivory jacket cut like two leaves and held by a glowing stone, ivory shorts over dark tights, a wide silk sleeve on one arm and a long glove on the other,
// and from the belt a tail of long pointed petals that run from ivory or deep teal into glowing mint, sown with small stars. Everything is made out of the shape of her body (flesh.js): fitted pieces are that shape a little larger, cut with clean edges; loose ones hang from it.
import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  attribute,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  normalView,
  positionGeometry,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
} from 'three/tsl';
import { TAU, V, clamp, cord, curve, lerp, merge, panel, sheet, smooth } from '../build.js';
import { J, LIMB, lower, onto, part, ring, skinOf, slope, spine, torso, upper } from '../flesh.js';
import { NETS, down } from '../cloth.js';
import { cloverShape } from './leaf.js';
import { HAND } from '../hand.js';
import { STICKERS, cutOut } from './stickers.js';
import { col, line, over } from '../toon.js';

const S = [1, -1],
  bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2)),
  hyp = Math.hypot,
  fold = (x) => Math.abs(Math.sin(x / 2)); // fold: 0 in the valley, 1 on the hill
const IVORY = ['#f7f1e4', '#bdb7cc'],
  TEAL = ['#28676a', '#1b4a51'],
  NIGHT = ['#2d3948', '#1e2634'],
  JADE = ['#3f9f88', '#266a69'],
  MINT = ['#aef0cd', '#6fc6b0'],
  PALE = '#6f7488',
  DARK = '#0c1318',
  DEEP = '#0c2529',
  GOLDINK = '#4a3120';
// how far along a bone a place is, past its ends too; and how far from it
const reach = (b, p) => ((p.x - b.A.x) * b.d.x + (p.y - b.A.y) * b.d.y + (p.z - b.A.z) * b.d.z) / (b.l * b.l),
  gone = (b, p) => {
    const t = clamp(reach(b, p));
    return hyp(p.x - b.A.x - b.d.x * t, p.y - b.A.y - b.d.y * t, p.z - b.A.z - b.d.z * t);
  };
const frameOf = (b, near = V(0, 0, 1)) => {
  const d = b.d.clone().normalize(),
    n = near.clone().addScaledVector(d, -near.dot(d)).normalize();
  return { d, n, m: V().crossVectors(d, n) };
};

// ---- small hard things
const basis = (n, up = V(0, 1, 0)) => {
  const N = n.clone().normalize(),
    Y = up.clone().addScaledVector(N, -up.dot(N)).normalize();
  return { N, Y, X: V().crossVectors(Y, N) };
};
// a cut stone with flat faces: n sides, a point above and below
function shard(c, w, h, d, normal = V(0, 0, 1), n = 6) {
  const { N, Y, X } = basis(normal),
    at = (a, y, k) =>
      c
        .clone()
        .addScaledVector(X, Math.sin(a) * w * k)
        .addScaledVector(Y, y * h)
        .addScaledVector(N, Math.cos(a) * d * k),
    ringOf = (y, k) => Array.from({ length: n }, (_, i) => at((i / n) * TAU, y, k)),
    R = [ringOf(0.32, 1), ringOf(-0.22, 0.94)],
    top = at(0, 1, 0),
    low = at(0, -1, 0),
    t = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    t.push([top, R[0][i], R[0][j]], [R[0][i], R[1][i], R[1][j]], [R[0][i], R[1][j], R[0][j]], [R[1][i], low, R[1][j]]);
  }
  const pos = [],
    nor = [];
  for (const T of t) {
    const m = V().subVectors(T[1], T[0]).cross(V().subVectors(T[2], T[0])).normalize();
    for (const p of T) {
      pos.push(p.x, p.y, p.z);
      nor.push(m.x, m.y, m.z);
    }
  }
  const g = new THREE.BufferGeometry(),
    k = pos.length / 3;
  for (const [name, arr, q] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['soft', nor, 3],
    ['aux', new Array(k * 4).fill(0), 4],
    ['more', Array.from({ length: k * 2 }, (_, i) => i % 2), 2],
    ['net', new Array(k * 2).fill(0), 2],
  ])
    g.setAttribute(name, new THREE.Float32BufferAttribute(arr, q));
  g.setIndex(pos.slice(0, k).map((_, i) => i));
  return g;
}
// a star with four points, a little domed
const star = (c, r, normal, { long = 1.5, p = 0.62, h = 0.05, up } = {}) => {
  const { N, Y, X } = basis(normal, up);
  return sheet(8, 64, (v, u) => {
    const a = u * TAU,
      C = Math.cos(a),
      Z = Math.sin(a),
      k = v < 0.7 ? v / 0.7 : (1 - v) / 0.3,
      q = r * (Math.abs(C) ** p + Math.abs(Z) ** p) ** (-1 / p);
    return c
      .clone()
      .addScaledVector(X, Z * q * k)
      .addScaledVector(Y, C * q * k * long)
      .addScaledVector(N, v < 0.7 ? h * (1 - k) + h * 0.3 : 0);
  });
};
// a leaf or a feather, from its root along a way
const leaf = (root, dir, normal, len, wide, { bow = 0.15, h = 0.03 } = {}) => {
  const D = dir.clone().normalize(),
    { N, X } = basis(normal, D);
  return sheet(20, 20, (v, u) => {
    const a = u * TAU,
      w = wide * Math.sin(Math.PI * clamp(v * 0.93 + 0.07) ** 0.8) ** 0.8 * (v === 1 ? 0 : 1),
      y = Math.cos(a);
    const p = root
      .clone()
      .addScaledVector(D, v * len)
      .addScaledVector(X, Math.sin(a) * w)
      .addScaledVector(N, bow * len * Math.sin(v * 2.4) + y * h * (v === 0 || v === 1 ? 0.2 : 1));
    p.aux = [w * (1 - Math.abs(Math.sin(a))), (1 - v) * len, 0, v];
    return p;
  });
};

export function createBody(toon, cloth) {
  const { stuff, plain, gold, gem, GOLD } = toon,
    parts = [];
  let mode = 'body';
  const set = toon.mode,
    add = (geo, mat, { net = null, ink = DEEP, k = 1 } = {}) => parts.push({ geo: Array.isArray(geo) ? merge(geo) : geo, mat, net, ink, k, mode });
  toon = Object.assign(Object.create(toon), {
    mode: (m) => {
      mode = m;
      set(m);
    },
  }); // mode: 'arm', 'hand' and 'left' move with her arms (arm.js)
  const G = { ink: GOLDINK, k: 0.6 },
    STONE = { ink: '#0b2f2c', k: 0.7 };
  // her sign, a clover on a piece of clothing; star: how big the gold star is that shows its points between the leaves
  const lucky = (c, n, size, { star: s = 0, long = 1.15, up = V(0, 1, 0), stem = false, line: l = 0.7 } = {}) => {
    const { leaf, ink } = toon.clover(),
      g = cloverShape(c.clone().addScaledVector(n.clone().normalize(), s ? 0.045 : 0.012), n, {
        size,
        up,
        stem,
        line: l,
        fine: 0.7,
        height: 0.8,
        loose: 0.1,
      });
    if (s) add(star(c, s, n, { long, h: 0.035, up, p: 0.6 }), gold(), { ...G, k: 0.5 });
    add(
      cloverShape(c.clone().addScaledVector(n.clone().normalize(), s ? 0.03 : 0), n, { size: size * 1.1, up, fine: 0.7, height: 0.6, stem: false })
        .leaves,
      gold(),
      { ...G, k: 0.5 },
    );
    /* a gold setting: green on green it could not be seen */ add(g.leaves, leaf, { ink });
    add(stem ? [g.bead, g.stalk] : g.bead, gold(), { ...G, k: 0.35 });
  };
  const deep = attribute('more', 'vec2').x,
    inFold = (k = 0.55) => over(deep.sub(k)),
    foldInk = (k = 0.92) => over(deep.sub(k)).mul(0.28);
  const dye = (a, b, k) => ({ base: mix(col(a[0]), col(b[0]), k), shade: mix(col(a[1]), col(b[1]), k) });
  // a pressed crease, drawn sharp: a thin wedge from one place on her front to another
  const crease = (P, x0, y0, x1, y1, w, bow = 0) => {
    const dx = x1 - x0,
      dy = y1 - y0,
      l = hyp(dx, dy),
      x = P.x.sub(x0),
      y = P.y.sub(y0),
      t = x
        .mul(dx)
        .add(y.mul(dy))
        .div(l * l),
      d = x.mul(dy).sub(y.mul(dx)).div(l),
      h = t.clamp(0, 1);
    return over(
      h
        .mul(h.oneMinus())
        .mul(h.oneMinus())
        .mul(6.75 * w)
        .sub(abs(d.sub(h.mul(h.oneMinus()).mul(4 * bow))))
        .sub(0.0035),
    );
  };
  const all = (P, L) =>
    L.map((c) => crease(P, ...c))
      .reduce((a, b) => max(a, b))
      .mul(0.5); // only half as dark as a shade: full ones looked cut in with a knife
  // small stars woven into the cloth, strewn unevenly round her
  const stars = (P, nx = 5, ny = 2.6, size = 0.05, some = 0.5) => {
    const g = vec2(atan(P.x.add(0.3), P.z.add(0.08)).mul(nx), P.y.mul(ny)),
      c = floor(g),
      r = (k) => fract(sin(dot(c, vec2(127.1, 311.7)).add(k * 17.3)).mul(43758.5)),
      q = fract(g)
        .sub(0.5)
        .sub(vec2(r(1).sub(0.5), r(2).sub(0.5)).mul(0.55)),
      x = abs(q.x).mul(1.35 / nx),
      y = abs(q.y).div(ny * 1.5);
    return over(r(4).mul(0.6).add(0.4).mul(size).sqrt().sub(x.add(1e-5).sqrt()).sub(y.add(1e-5).sqrt())).mul(step(r(3), some));
  };
  // silk that runs from one colour into another down its length, with a gold hem, a fine second line, a lining and stars
  const silk =
    (A, B, { from = 0.2, to = 1, wide = 0.05, second = 0.1, lining = null, sides = true, sown = 0.5, glow = 0.45, ribs = true } = {}) =>
    ({ aux, P }) => {
      const vein = ribs
          ? max(line(aux.x.sub(aux.w.mul(3.4)).mul(2.6).fract().sub(0.5), 0.022).mul(smoothstep(0.1, 0.25, aux.w)), 0).mul(
              over(aux.x.sub(second + 0.05)),
            )
          : float(0),
        g = smoothstep(from, to, aux.w),
        e = sides ? min(aux.x, aux.y) : aux.y,
        trim = max(over(float(wide).sub(e)), line(e.sub(second), 0.006)),
        inner = step(0.5, aux.z),
        c = dye(A, B, g),
        l = lining || [TEAL, JADE],
        d = dye(l[0], l[1], g),
        hem = over(float(wide).sub(e));
      return {
        base: mix(mix(mix(c.base, col('#ffffff'), vein.mul(0.28)), d.base, inner), col(GOLD[0]), mix(trim, hem, inner)),
        shade: mix(mix(c.shade, d.shade, inner), col(GOLD[1]), mix(trim, hem, inner)),
        dark: inFold(0.6),
        ink: max(foldInk(0.94), line(e.sub(wide), 0.004).mul(0.7)),
        sheen: vein.mul(inner.oneMinus()).mul(0.9),
        lit: stars(P, 5, 2.6, 0.052, sown)
          .mul(smoothstep(0.12, 0.4, aux.w))
          .mul(over(e.sub(second + 0.03)))
          .mul(inner.oneMinus())
          .mul(glow ? 1 : 0),
      };
    };

  // embroidery: a thin stem that swings to both sides, a leaf in every bend. along: how far along the seam; off: how far from the middle of the band
  const vine = (along, off, { len = 0.4, amp = 0.03, leaf = 0.08, thin = 0.009, from = null, to = 0 } = {}) => {
    // from, to: only this half wave up to that one, so that it begins and ends with a whole leaf and a stem that runs out to a point; without them it goes all round
    const kept =
      from === null
        ? null
        : (x) => {
            const h = x.mul(2),
              a = h.sub(from),
              z = float(to + 1).sub(h);
            return [step(0, a).mul(step(0, z)), min(a, z).mul(1.6).clamp(0, 1)];
          };
    const x = along.div(len),
      half = x.mul(2),
      c = floor(half),
      side = c.mod(2).mul(-2).add(1),
      q = fract(half)
        .sub(0.5)
        .mul(len / 2),
      y = off.sub(sin(x.mul(TAU)).mul(amp)),
      t = off
        .sub(side.mul(amp * 0.7))
        .mul(side)
        .negate()
        .div(leaf),
      lean = q.add(t.mul(leaf * 0.45)),
      tt = t.clamp(0, 1),
      [on, slim] = kept ? kept(x) : [float(1), float(1)];
    return max(
      kept ? over(slim.mul(thin).sub(abs(y))) : line(y, thin),
      over(
        tt
          .mul(tt.oneMinus())
          .mul(4)
          .mul(tt.oneMinus().mul(0.6).add(0.55))
          .mul(leaf * 0.36)
          .sub(abs(lean)),
      )
        .mul(step(0.02, t))
        .mul(step(t, 0.98)),
    ).mul(on);
  };
  // a small four-pointed star, for buttons and patterns
  const spark = (x, y, r, long = 1.4) => over(float(Math.sqrt(r)).sub(abs(x).add(1e-5).sqrt()).sub(abs(y).div(long).add(1e-5).sqrt()));

  // ---- small patterns printed on the cloth, tone on tone. a, b: the place on it in units; far: how far apart; r: how large; dots, or diamonds. From afar, where they would only flicker, they fade away
  const print = (a, b, { far = 0.1, r = 0.014, kind = 'dot', wide = 1 } = {}) => {
      const g = vec2(a.div(far), b.div(far)),
        one = (q) => {
          const x = abs(q.x).mul(far).mul(wide),
            y = abs(q.y).mul(far);
          return kind === 'dot' ? length(vec2(x, y)) : x.div(0.86).add(y);
        },
        d = min(one(fract(g).sub(0.5)), one(fract(g.add(0.5)).sub(0.5)));
      return over(float(r).sub(d)).mul(smoothstep(0.42, 0.16, fwidth(P0.y).div(far)));
    },
    P0 = positionGeometry;
  const sewn = (c, m, tone, k = 0.5) => ({ ...c, base: mix(c.base, col(tone[0]), m.mul(k)), shade: mix(c.shade, col(tone[1]), m.mul(k)) });
  // round a bone and along it, worked out for every pixel: carried by the points it tore where the angle starts anew. n: how many times the pattern fits round, so it closes. Gives [round, along, how far apart the marks are there compared with `far`]
  // the same round a whole arm: at the elbow the two bones are mixed over a hand's breadth, measured from the elbow both ways, so the pattern runs through without a cut
  const roundArm = (P, s, n, far) => {
    const v = (x) => vec3(x.x, x.y, x.z),
      [U, F] = [LIMB[s].upper, LIMB[s].fore],
      q = P.sub(v(F.A)),
      [f, g] = FR[s],
      w = smoothstep(-0.55, 0.55, dot(q, v(f.d).add(v(g.d)).mul(0.5))),
      of = (b, k, o) => {
        const r = k ? P.sub(v(F.A)) : P.sub(v(U.A));
        return dot(r, v(o));
      },
      x = mix(of(U, 0, f.m), of(F, 1, g.m), w),
      z = mix(of(U, 0, f.n), of(F, 1, g.n), w),
      y = mix(of(U, 0, f.d).sub(U.l), of(F, 1, g.d), w);
    return [atan(x, z).mul((n * far) / TAU), y, length(vec2(x, z)).mul(TAU / (n * far))];
  };

  const SUIT = upper(0.4),
    COAT = upper(1),
    HIPS = lower(0.8);
  // where the arm begins: the suit ends there, the bare shoulder starts
  const nearArm = (p) =>
      (part.trunk(p.x, p.y, p.z, 0.4) - part.arm(p.x > spine(p.y) ? 1 : -1, p.x, p.y, p.z)) * 0.5 +
      0.06 * smooth(-2.3, -2.7, p.y) /* under her arm the edges of suit and jacket lie on her side and not in the fold, where they were torn */,
    armX = curve([
      [-4.7, 1.35],
      [-3.7, 0.98],
      [-3.2, 1.04],
      [-2.9, 1.12],
      [-2.5, 1.17],
      [-2.2, 1.3],
      [-1.5, 1.4],
    ]),
    arm = (p) => Math.max(Math.min(nearArm(p), (Math.abs(p.x - spine(p.y)) - 0.74) * 1.2), (Math.abs(p.x - spine(p.y)) - armX(p.y)) * 0.8);
  // The suit goes higher up under her arm than the jacket: with one and the same edge a tongue of bare skin hung out below her shoulder
  const pit = (p) => arm(p) - 0.2 * smooth(-2.42, -2.62, p.y) * smooth(0.12, 0.02, nearArm(p) - 0.06);
  // along the whole arm: 0 the shoulder, 1 the elbow, 2 the wrist; and round it
  const FR = Object.fromEntries(S.map((s) => [s, ['upper', 'fore'].map((k) => frameOf(LIMB[s][k], V(-s * 0.3, 0, 1)))])),
    q0 = V(),
    alongArm = (s, p) => {
      const U = LIMB[s].upper,
        F = LIMB[s].fore,
        on = gone(U, p) < gone(F, p);
      return on ? reach(U, p) : 1 + reach(F, p);
    },
    round = (s, k, p) => {
      const fr = FR[s][k],
        b = k ? LIMB[s].fore : LIMB[s].upper;
      return Math.atan2(q0.subVectors(p, b.A).dot(fr.m), q0.dot(fr.n));
    };
  const armBox = (s, y0, y1) => [
    [Math.min(J.elbow[s].x, J.wrist[s].x, J.shoulder[s].x) - 0.5, y0, -1.25],
    [Math.max(J.elbow[s].x, J.wrist[s].x, J.shoulder[s].x) + 0.5, y1, 0.65],
  ];
  // folds at the bend of the elbow
  const pleat = (s, p) => {
    const t = alongArm(s, p),
      g = round(s, t < 1 ? 0 : 1, p);
    return [bell(t, 1, 0.2) + 0.4 * bell(t, 0.62, 0.12), fold(t * 17 + 1.5 * Math.sin(g + s) + 0.7 * Math.sin(g * 2 + 1))];
  };

  // ---- bare shoulders and upper arms. held: how far a place at her shoulder goes with the arm when it is raised. What lies on the side of her body stays, or it hangs out under the arm as a flap; the round of the shoulder goes with it little by little
  const held = (s, p) => {
    const U = LIMB[s].upper,
      u = reach(U, p) * U.l,
      d = arm(p);
    return smooth(-0.14, 0.62, u) * lerp(smooth(-0.04, 0.32, d), smooth(-0.05, 0.08, d), smooth(0.3, 0.75, u));
  };
  for (const s of S) {
    toon.mode(s < 0 ? 'shoulder' : 'body');
    add(
      skinOf(SUIT, {
        box: armBox(s, s > 0 ? -3.6 : -3.5, -1.35),
        cell: 0.036,
        paint: (p) => ({ aux: [0, 0, 0, held(s, p)] }),
        cut: (p) => Math.min((p.x * s > 0 ? 1 : -1) * 9, pit(p) + 0.1, 0.8 - alongArm(s, p)),
        lip: 0,
      }),
      toon.skin(),
      { ink: '#8d5a52', k: 0.8 },
    );
  }
  toon.mode('body');

  // ---- the suit: high neck, cut in at the shoulders, gold lines that follow her
  const suitCut = (p) => Math.min(-1.27 + 0.05 * p.z - p.y, -pit(p), p.y + 4.6);
  add(
    skinOf(SUIT, {
      box: [
        [-1.45, -4.7, -1.0],
        [1.45, -1.05, 1.0],
      ],
      cell: 0.032 /* coarser, the edge under a raised arm was torn */,
      off: 0.032,
      cut: suitCut,
      lip: 0.03,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.8, z + 0.1),
      paint: (p) => ({ aux: [suitCut(p), p.x - spine(p.y), 0, 0], ink: p.y > -1.6 ? 0.25 + 0.75 * smooth(0.02, 0.1, suitCut(p)) : 1 }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const x = abs(aux.y),
          wayRound = atan(aux.y, P.z.add(0.12)).mul(0.62) /* measured round her: straight across, the lines were drawn out at her sides */,
          da = wayRound.add(P.y.mul(0.8)).mul(4.6),
          db = wayRound.sub(P.y.mul(0.8)).mul(4.6),
          net = max(line(fract(da).sub(0.5), 0.02), line(fract(db).sub(0.5), 0.02))
            .mul(over(x.sub(0.12)))
            .mul(step(P.y, -2.6))
            .mul(0.5),
          side = line(x.sub(0.5).sub(P.y.add(3.4).mul(0.16)), 0.011).mul(step(P.y, -2.95)),
          mid = line(aux.y, 0.007).mul(step(P.y, -1.74)).mul(step(0, P.z)), // The collar is quiet: its hem, one fine line under it, one where it ends. What is embroidered lies lower, on the plain cloth between the lapels: one stem with leaves from the collar down to the stone, a star at its head, and a fine paler line at either side. So neither place is full and none is empty.
          low = P.y.negate(),
          neck = max(line(low.sub(1.352), 0.006), line(low.sub(1.61), 0.009)),
          front = step(0, P.z),
          way = low.sub(1.86),
          stem = vine(way, aux.y, { len: 0.25, amp: 0.02, leaf: 0.08, thin: 0.0075, from: 0, to: 2 }),
          head = spark(aux.y, low.sub(1.775), 0.052, 1.5),
          beads = max(
            over(float(0.011).sub(length(vec2(aux.y.abs().sub(0.055), low.sub(1.775))))),
            over(float(0.008).sub(length(vec2(aux.y.abs().sub(0.088), low.sub(1.775))))),
          ),
          sewn = max(stem, max(head, beads)).mul(front),
          pale = max(line(aux.y.abs().sub(0.165), 0.0045), line(aux.y.abs().sub(0.185), 0.003))
            .mul(over(low.sub(1.66)))
            .mul(step(low, 2.7))
            .mul(front)
            .mul(0.55),
          e = max(over(float(0.042).sub(aux.x)), max(side, neck)),
          c = dye(TEAL, JADE, smoothstep(-3.0, -4.4, P.y).mul(0.7));
        return {
          base: mix(mix(c.base, col(MINT[1]), max(net.mul(0.6), pale)), col(GOLD[0]), max(e, sewn)),
          shade: mix(mix(c.shade, col(MINT[1]), max(net.mul(0.3), pale.mul(0.7))), col(GOLD[1]), max(e, sewn)),
          ink: mid.mul(step(P.y, -2.6)).mul(0.45),
          dark: all(P, [
            [-0.55, -3.75, -0.2, -3.9, 0.02, 0.02],
            [0.45, -3.8, 0.12, -3.92, 0.02, -0.02],
          ]).mul(step(0, P.z)),
        };
      },
      { one: true },
    ),
  );
  add(
    [-3.42, -3.66, -3.9].map((y) => {
      const c = onto(SUIT, V(spine(y), y, 0.9), 0.05, 8);
      return star(c, 0.05, V(0, 0, 1), { long: 1.2, h: 0.03 });
    }),
    gold(),
    { ...G, k: 0.5 },
  );

  // ---- the short jacket: two ivory leaves that meet at the stone on her chest and part again; short behind
  const openAt = curve([
      [-1.4, 0.23],
      [-1.9, 0.27],
      [-2.3, 0.17],
      [-2.62, 0.05],
      [-2.95, 0.09],
      [-3.3, 0.2],
      [-3.75, 0.46],
    ]),
    neckAt = (p) => (p.y > -2.2 ? hyp(p.x, (p.z + 0.19) * 0.94) - 0.44 : 9),
    gap = (p) => (Math.abs(p.x - 0.03) - openAt(p.y)) * 0.92 + 1.6 * smooth(0.02, -0.4, p.z);
  const hemAt = (p) => {
      const x = Math.abs(p.x - 0.03),
        f = -3.3 - 0.3 * bell(x, 0.36, 0.26),
        b = -3.05 - 0.55 * bell(x, 0, 0.34);
      return lerp(b, f, smooth(-0.3, 0.05, p.z));
    },
    jacket = (p) => Math.min((p.y - hemAt(p)) * 0.8, gap(p), neckAt(p) - 0.07, -0.01 - arm(p));
  const turned = (p, k = 0) => {
    const e = Math.min(gap(p), neckAt(p) - 0.09),
      w = lerp(lerp(0.05, 0.34, smooth(-2.5, -1.8, p.y)), 0.26 + 0.56 * bell(p.x, 0, 0.34), smooth(0.05, -0.45, p.z));
    const L = [e + 0.03, w - e, p.y + 2.52, -0.03 - arm(p)];
    return k ? -k * Math.log(L.reduce((a, x) => a + Math.exp(-x / k), 0)) : Math.min(...L);
  };
  add(
    skinOf(COAT, {
      box: [
        [-1.35, -3.95, -1.2],
        [1.35, -1.3, 1.15],
      ],
      cell: 0.031,
      off: 0.085,
      cut: (p) => Math.min(jacket(p), 0.08 - turned(p)),
      /* nothing of it lies under the turned edge, where it came through */ lip: 0.055,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.75, z + 0.3) * 0.64 + 0.42 * COAT(x, y, z),
      paint: (p) => ({ aux: [jacket(p), (p.y - hemAt(p)) * 0.8, -0.01 - arm(p), turned(p)] }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const g = max(
            over(aux.w.add(0.02)) /* and where the turned edge begins: a pale splinter showed there */,
            max(
              over(float(0.05).sub(aux.x)),
              over(
                aux.z
                  .sub(0.17)
                  .mul(0.09)
                  .clamp(0, 0.007)
                  .sub(abs(aux.x.sub(0.105))),
              ) /* runs out thin where the armhole begins */,
            ),
          ) /* no second line along the armhole, there it wandered */,
          low = over(float(0.2).sub(aux.y))
            .mul(over(aux.y.sub(0.15)))
            .mul(0),
          seam = line(abs(P.x.sub(0.03)).sub(0.56), 0.004)
            .mul(step(P.y, -3.0))
            .mul(step(0.1, P.z));
        const v = vine(atan(P.x.sub(0.03).abs(), P.z.add(0.2)).mul(0.95), aux.y.sub(0.27), { len: 0.3, amp: 0.026, leaf: 0.095, from: 4, to: 6 }).mul(
          step(0.1, P.z),
        );
        return {
          ...dye(IVORY, GOLD, max(max(g, low), v.mul(0.85))),
          ink: max(line(aux.x.sub(0.05), 0.004).mul(0.7), seam.mul(0.0)),
          dark: all(P, [
            [1.0, -2.3, 0.62, -2.5, 0.022, 0.03],
            [0.95, -2.56, 0.66, -2.68, 0.015, 0.02],
            [-1.0, -2.4, -0.6, -2.56, 0.022, -0.03],
            [-0.95, -2.64, -0.64, -2.74, 0.015, -0.02],
            [0.7, -3.1, 0.42, -3.25, 0.018, 0.02],
            [-0.72, -3.15, -0.42, -3.28, 0.018, -0.02],
          ]).mul(step(0.1, P.z)),
        };
      },
      { one: true, soft: true },
    ),
    { ink: PALE },
  );
  // a turned edge of jade silk lies on it, broad at the shoulders, running out in a point above the stone; behind it is a small pointed cape
  add(
    skinOf(COAT, {
      box: [
        [-1.2, -2.65, -1.2],
        [1.2, -1.3, 1.1],
      ],
      cell: 0.02,
      off: 0.155,
      cut: (p) => turned(p),
      lip: 0.05,
      calm: COAT,
      paint: (p) => ({ aux: [turned(p), turned(p, 0.035), 0, 0] }),
    }),
    stuff(
      null,
      ({ aux, P }) => ({
        ...dye(JADE, GOLD, over(float(0.038).sub(aux.x))),
        ink: line(aux.x.sub(0.038), 0.004).mul(0.7),
        lit: line(aux.y.sub(0.052), 0.006) /* its corners are round: a sharp corner between two lines of the net came out torn */,
      }),
      { one: true },
    ),
  );
  // the stone that holds it: a gold star, a cut stone, two fine chains to the shoulders
  {
    const c = onto(COAT, V(0.03, -2.58, 0.9), 0.13, 8),
      n = V(0.05, 0.05, 1);
    lucky(c, n, 0.19, { star: 0.36, long: 1.2 });
    add(
      S.map((s) =>
        cord(
          (t) => {
            const x = 0.03 + s * lerp(0.1, 0.62, t),
              y = -2.54 + 0.45 * t ** 1.7 - 0.13 * Math.sin(t * Math.PI);
            return onto(COAT, V(x, y, 0.9), 0.155, 6);
          },
          0.013,
          { rows: 40 },
        ),
      ),
      gold(),
      { ...G, k: 0.4 },
    );
    // on the collar: turned as the cloth lies there, and as far out as all four leaves need to clear it (it sank in where the neck meets her chest)
    const t = onto(SUIT, V(0, -1.45, 0.3), 0.032),
      m = slope(SUIT, t).normalize(),
      Y = V(0, 1, 0).addScaledVector(m, -m.y).normalize(),
      X = V().crossVectors(Y, m);
    let out = 0;
    for (let i = 0; i < 24; i++)
      for (const r of [0.06, 0.125]) {
        const a = (i / 24) * TAU,
          p = t
            .clone()
            .addScaledVector(X, Math.cos(a) * r)
            .addScaledVector(Y, Math.sin(a) * r);
        out = Math.max(out, 0.034 - SUIT(p.x, p.y, p.z));
      }
    lucky(t.addScaledVector(m, out), m, 0.105, { star: 0.15, long: 1.1, line: 0.6 });
  }

  // ---- a sticker on her right upper arm: her clover on holographic foil (toon.js, sticker). It is laid round the arm, so it bends with it. aux: the place on it (1 = the tip of a leaf), how far from its edge
  // Four heart leaves and a stalk with a white edge round all of it, small, on the round of her shoulder. far(x, y): how far a place is from the drawing, the same formula as in toon.js
  {
    toon.mode('shoulder');
    const s = -1,
      U = LIMB[s].upper,
      fr = frameOf(U, V(-0.8, 0, 0.62)),
      size = 0.135,
      wide = 0.27,
      rim = 0.115,
      far = (x, y) => {
        let d = 9;
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2,
            X = Math.abs(x * Math.cos(a) - y * Math.sin(a)),
            Y = x * Math.sin(a) + y * Math.cos(a);
          d = Math.min(d, hyp(X - 0.275, Y - 0.73) - 0.29, Math.max((X - Y * 0.86) * 0.76, Y - 0.82, (X + Y - 1) * 0.707));
        }
        const t = clamp((-y - 0.1) / 1.2),
          bend = 0.16 * t * t;
        return Math.min(d, hyp(x - bend, y + 0.1 + 1.2 * t) - 0.05);
      };
    const edgeOf = (a) => {
        let r = 1.6;
        while (r > 0.5 && far(Math.sin(a) * r, Math.cos(a) * r) > rim) r -= 0.004;
        return r;
      },
      N = 260,
      E0 = Array.from({ length: N }, (_, i) => edgeOf((i / N) * TAU)),
      E1 = E0.map((_, i) => {
        let q = 0;
        for (let k = -3; k <= 3; k++) q += E0[(i + k + N) % N];
        return q / 7;
      }),
      mid = U.A.clone().addScaledVector(U.d, 0.05);
    add(
      sheet(
        26,
        N,
        (v, u) => {
          const a = u * TAU,
            r = E1[Math.round(u * N) % N] * v,
            x = Math.sin(a) * r,
            y = Math.cos(a) * r,
            g = (x * size) / wide,
            p = onto(
              SUIT,
              mid
                .clone()
                .addScaledVector(fr.d, -y * size)
                .addScaledVector(fr.n, Math.cos(g) * wide)
                .addScaledVector(fr.m, Math.sin(g) * wide),
              0.007,
              6,
            );
          p.aux = [x, y, 0, held(s, p)];
          p.ink = 0.5;
          return p;
        },
        { closed: false },
      ),
      toon.sticker(),
      { ink: '#a9847c', k: 0.4 },
    );
    parts.at(-1).sticker = 'clover';
    // three more to choose from (stickers.js): the same way on her arm, each cut along its own outline
    for (const kind of Object.keys(STICKERS)) {
      const size = STICKERS[kind].size,
        edge = cutOut(kind),
        n = edge.length;
      add(
        sheet(
          16,
          n,
          (v, u) => {
            const a = u * TAU,
              r = edge[Math.round(u * n) % n] * v,
              x = Math.sin(a) * r,
              y = Math.cos(a) * r,
              g = (x * size) / wide,
              p = onto(
                SUIT,
                mid
                  .clone()
                  .addScaledVector(fr.d, -y * size)
                  .addScaledVector(fr.n, Math.cos(g) * wide)
                  .addScaledVector(fr.m, Math.sin(g) * wide),
                0.007,
                6,
              );
            p.aux = [x, y, 0, held(s, p)];
            p.ink = 0.5;
            return p;
          },
          { closed: false },
        ),
        toon.foil(kind, { x: fr.m, y: fr.d.clone().negate(), z: fr.n }),
        { ink: '#a9847c', k: 0.4 },
      );
      parts.at(-1).sticker = kind;
    }
    toon.mode('body');
  }

  // ---- her left shoulder: three pointed petals over three longer ones, a stone on top
  {
    const s = 1,
      U = LIMB[s].upper,
      fr = frameOf(U, V(0, 0, 1)),
      turn = (p) => {
        const q = V().subVectors(p, U.A);
        return Math.atan2(q.dot(fr.n), q.x * 0.96 + q.y * 0.2) + 0.12;
      },
      petals = (top, low, dip, shift, wide) => (p) => {
        if (p.x < 0.5) return -1;
        const g = turn(p),
          t = reach(U, p) * U.l,
          k = Math.abs((((((g + shift) / 0.95 + 0.5) % 1) + 1) % 1) - 0.5) * 2;
        return Math.min((low - dip * k ** 1.5 - t) * 0.85, t - top, (wide - Math.abs(g)) * 0.35);
      };
    const plate = (c, off) =>
      skinOf(COAT, {
        box: [
          [0.45, -3.3, -1.05],
          [2.15, -1.2, 0.85],
        ],
        cell: 0.036,
        off,
        cut: c,
        lip: 0.05,
        paint: (p) => ({ aux: [c(p), 0, 0, clamp((reach(U, p) * U.l + 0.3) / 1.2)] }),
      });
    const M = (A, B) =>
      stuff(
        null,
        ({ aux }) => {
          const g = max(over(float(0.04).sub(aux.x)), line(aux.x.sub(0.09), 0.006)),
            c = dye(A, B, aux.w);
          return { base: mix(c.base, col(GOLD[0]), g), shade: mix(c.shade, col(GOLD[1]), g), ink: line(aux.x.sub(0.04), 0.004) };
        },
        { edge: -0.1 },
      );
    add(plate(petals(-0.2, 0.98, 0.42, 0.475, 0.94), 0.12), M(TEAL, JADE));
    add(plate(petals(-0.4, 0.6, 0.36, 0, 1.42), 0.175), M(IVORY, IVORY), { ink: PALE });
    const c = onto(COAT, V(1.35, -1.6, -0.12), 0.2, 8),
      n = V(0.75, 0.6, 0.25);
    lucky(c, n, 0.125, { star: 0.22, line: 0.6 });
  }

  // ---- her left arm: a sleeve of its own, close at the elbow, then wide like a bell
  {
    const s = 1,
      U = LIMB[s].upper,
      F = LIMB[s].fore,
      A = (x, y, z) => part.arm(s, x, y, z),
      c = (p) => {
        const t = alongArm(s, p);
        return t < 1 ? (t - 0.6) * U.l : (1.42 - t) * F.l;
      };
    add(
      skinOf(A, {
        box: armBox(s, -4.9, -2.7),
        cell: 0.04,
        off: 0.06,
        cut: c,
        lip: 0.05,
        calm: A,
        bump: (x, y, z) => {
          const p = V(x, y, z),
            [m, f] = pleat(s, p);
          return 0.032 * m * (f - 0.4);
        },
        paint: (p) => {
          const [m, f] = pleat(s, p);
          return {
            aux: [
              c(p),
              round(s, alongArm(s, p) < 1 ? 0 : 1, p) * 0.3,
              smooth(2.85, 2.95, Math.abs(round(s, alongArm(s, p) < 1 ? 0 : 1, p))) /* the seam behind, where the way round begins anew */,
              0,
            ],
            free: m * (1 - f) * 1.2,
          };
        },
      }),
      stuff(
        null,
        ({ aux }) => ({
          ...sewn(
            dye(
              IVORY,
              GOLD,
              max(
                max(over(float(0.055).sub(aux.x)), line(aux.x.sub(0.12), 0.007)),
                vine(aux.y, aux.x.sub(0.24), { len: 0.38, amp: 0.028, leaf: 0.105 })
                  .mul(over(aux.x.sub(0.13)))
                  .mul(step(aux.z, 0.01))
                  .mul(0.85),
              ),
            ),
            print(aux.y, aux.x, { far: 0.12, r: 0.019, kind: 'diamond' })
              .mul(over(aux.x.sub(0.4)))
              .mul(step(aux.z, 0.01)),
            ['#8fb9ab', '#7f97a8'],
            0.7,
          ),
          dark: inFold(0.55),
          ink: max(foldInk(), line(aux.x.sub(0.055), 0.004).mul(0.7)),
        }),
        { one: true, soft: true },
      ),
      { ink: PALE },
    );
    const fr = FR[s][1],
      wave = (a) => a * 7 + 0.8 * Math.sin(a * 2 + 1),
      far = (a) => 1 + 0.14 * Math.sin(a - 0.6),
      BELL = (u, v) => {
        const a = u * TAU,
          h = fold(wave(a)),
          r = lerp(0.275, 0.56, v ** 1.35) + 0.075 * (h - 0.5) * smooth(0.1, 0.8, v),
          t = lerp(0.2, 1.05 * far(a), v) * F.l;
        return F.A.clone()
          .addScaledVector(fr.d, t)
          .addScaledVector(fr.n, r * Math.cos(a))
          .addScaledVector(fr.m, r * Math.sin(a) * 0.92)
          .add(V(0.03 * v, 0, -0.06 * v));
      };
    const CF = NETS.cuff;
    cloth.hang('cuff', (i, v) => {
      const a = (i / CF.cols) * TAU,
        r = lerp(0.275, 0.56, v ** 1.35),
        t = lerp(0.2, 1.05 * far(a), v) * F.l;
      return F.A.clone()
        .addScaledVector(fr.d, t)
        .addScaledVector(fr.n, r * Math.cos(a))
        .addScaledVector(fr.m, r * Math.sin(a) * 0.92)
        .add(V(0.03 * v, 0, -0.06 * v));
    });
    // the forearm goes on under it, in the same glove as the hand
    {
      const cut = (p) => {
        const t = alongArm(s, p);
        return Math.min(t - 1.12, 1.985 - t) * F.l;
      };
      add(skinOf(A, { box: armBox(s, -6.1, -3.7), cell: 0.04, off: 0.012, cut, lip: 0, calm: A }), stuff(null, plain(...TEAL), { one: true }), {
        ink: DARK,
        k: 0.8,
      });
    }
    add(
      panel(BELL, {
        rows: 56,
        cols: 120,
        thick: 0.03,
        round: true,
        net: (u, v) => [u * CF.cols, v * CF.segs],
        out: (p) => p.clone().sub(F.A).addScaledVector(fr.d, -p.clone().sub(F.A).dot(fr.d)),
        dent: (u, v) => (1 - fold(wave(u * TAU))) * 1.15 * smooth(0.15, 0.5, v),
      }),
      stuff('cuff', (k) => {
        const q = silk(IVORY, MINT, { from: 0.35, to: 1.05, wide: 0.05, second: 0.105, sides: false, sown: 0.6, ribs: false })(k);
        return q;
      }),
      { net: 'cuff', ink: PALE },
    );
    add(
      cord(
        (t) => {
          const a = t * TAU;
          return F.A.clone()
            .addScaledVector(fr.d, 0.21 * F.l)
            .addScaledVector(fr.n, 0.29 * Math.cos(a))
            .addScaledVector(fr.m, 0.28 * Math.sin(a));
        },
        0.034,
        { loop: true, rows: 60 },
      ),
      gold(),
      G,
    );
  }

  // ---- her right arm: a long dark glove to a point above the elbow, an ivory guard on it with a stone
  {
    toon.mode('arm');
    const s = -1,
      U = LIMB[s].upper,
      F = LIMB[s].fore,
      A = (x, y, z) => part.arm(s, x, y, z),
      c = (p) => {
        const t = alongArm(s, p);
        return (t - 0.66 + 0.2 * bell(round(s, 0, p), -0.9, 0.7)) * U.l;
      };
    add(
      skinOf(A, {
        box: armBox(s, -6.1, -2.4),
        cell: 0.04,
        off: 0.02,
        cut: (p) => Math.min(c(p), (1.985 - alongArm(s, p)) * F.l),
        lip: 0.04,
        calm: A,
        paint: (p) => {
          const [m, f] = pleat(s, p);
          return { aux: [c(p), 0, 0, 0], free: m * (1 - f) * 1.2 };
        },
      }),
      stuff(
        null,
        ({ aux, P }) => {
          const e = over(aux.x.sub(0.15)),
            A1 = roundArm(P, s, 14, 0.105),
            o = { far: 0.105, r: 0.0185, kind: 'diamond' };
          return sewn(
            dye(TEAL, GOLD, max(over(float(0.045).sub(aux.x)), line(aux.x.sub(0.11), 0.007))),
            print(A1[0], A1[1], { ...o, wide: A1[2] }).mul(e),
            MINT,
            0.5,
          );
        },
        { one: true },
      ),
    );
    const g = (p) => {
      const t = reach(F, p),
        a = round(s, 1, p);
      return Math.min((t - 0.42 + 0.24 * bell(a, -1.1, 0.8)) * F.l, (0.9 - t) * F.l);
    };
    add(
      skinOf(A, { box: armBox(s, -6.0, -3.5), cell: 0.036, off: 0.055, cut: g, lip: 0.055, calm: A, paint: (p) => ({ aux: [g(p), 0, 0, 0] }) }),
      stuff(
        null,
        ({ aux }) => ({
          ...dye(IVORY, GOLD, max(over(float(0.045).sub(aux.x)), line(aux.x.sub(0.1), 0.006))),
          ink: line(aux.x.sub(0.045), 0.004).mul(0.7),
        }),
        { one: true },
      ),
      { ink: PALE },
    );
    const fr = FR[s][1],
      n = fr.n.clone().multiplyScalar(Math.cos(-1.1)).addScaledVector(fr.m, Math.sin(-1.1)),
      at = onto(A, F.A.clone().addScaledVector(F.d, 0.56).addScaledVector(n, 0.3), 0.07, 6);
    lucky(at, n, 0.115, { up: fr.d.clone().negate(), stem: true, line: 0.6 });
    toon.mode('body');
  }

  // the light sees two round legs, not every hollow of the knee: those made stains
  const legWay = (s) =>
      [0, 2].map((i) =>
        curve([
          [J.hip[s].y, J.hip[s].getComponent(i) + (i ? 0.02 : 0)],
          [(J.hip[s].y + J.knee[s].y) / 2, (J.hip[s].getComponent(i) + J.knee[s].getComponent(i)) / 2 + (i ? 0.12 : s * 0.06)],
          [J.knee[s].y, J.knee[s].getComponent(i)],
          [(J.knee[s].y + J.ankle[s].y) / 2, (J.knee[s].getComponent(i) + J.ankle[s].getComponent(i)) / 2 - (i ? 0.1 : 0)],
          [J.ankle[s].y, J.ankle[s].getComponent(i)],
        ]),
      ),
    WAY = { 1: legWay(1), '-1': legWay(-1) },
    round2 = (x, y, z) => Math.min(...S.map((s) => hyp(x - WAY[s][0](y), z - WAY[s][1](y))));
  // ---- tights, dark, with a drawn star sign on her left thigh
  const SIGN = [
    [0.4, -6.95],
    [0.66, -7.25],
    [0.4, -7.6],
    [0.66, -7.93],
    [0.47, -8.28],
  ];
  add(
    skinOf(lower(0.35), {
      box: [
        [-1.9, -9.8, -1.5],
        [1.6, -5.7, 1.1],
      ],
      cell: 0.05,
      off: 0.02,
      lip: 0,
      calm: round2,
      cut: (p) => Math.min(p.y + 9.6, -5.8 - p.y),
    }),
    stuff(null, ({ P }) => {
      const F = step(0.12, P.z),
        dots = SIGN.map(([x, y], i) => {
          const a = abs(P.x.sub(x)).add(1e-5).sqrt(),
            b = abs(P.y.sub(y)).div(1.4).add(1e-5).sqrt();
          return over(
            float(Math.sqrt(i % 2 ? 0.075 : 0.055))
              .sub(a)
              .sub(b),
          );
        }).reduce((a, b) => max(a, b)),
        ways = SIGN.slice(1)
          .map(([x1, y1], i) => {
            const [x0, y0] = SIGN[i],
              dx = x1 - x0,
              dy = y1 - y0,
              l = hyp(dx, dy),
              x = P.x.sub(x0),
              y = P.y.sub(y0),
              t = x
                .mul(dx)
                .add(y.mul(dy))
                .div(l * l),
              d = x.mul(dy).sub(y.mul(dx)).div(l);
            return line(d, 0.005).mul(step(0.18, t)).mul(step(t, 0.82));
          })
          .reduce((a, b) => max(a, b));
      const leg = step(spine(-7), P.x),
        up = step(J.knee[1].y, P.y),
        axis = (k) => {
          const on = (s, b) => P.y.sub(b.A.y).div(b.d.y).mul(b.d[k]).add(b.A[k]),
            at = (s) => mix(on(s, LIMB[s].shin), on(s, LIMB[s].thigh), up);
          return mix(at(-1), at(1), leg);
        },
        x = P.x.sub(axis('x')),
        z = P.z.sub(axis('z')),
        n = 22,
        far = 0.118,
        net = print(atan(x, z).mul((n * far) / TAU), P.y, { far, r: 0.0175, wide: length(vec2(x, z)).mul(TAU / (n * far)) });
      // sheer: where one looks straight on it her skin shines through, in two clean steps; toward the edge the threads lie closer and it is dark. Small dark dots are woven in
      const flat = abs(normalView.z),
        thin = smoothstep(0.6, 0.66, flat)
          .mul(0.5)
          .add(smoothstep(0.86, 0.91, flat).mul(0.5)),
        top = over(P.y.add(6.62)),
        band = max(top, over(float(-9.0).sub(P.y))),
        k = thin.mul(0.27).add(0.1).mul(band.oneMinus()),
        c = dye(NIGHT, TEAL, smoothstep(-7.4, -9.2, P.y).mul(0.4)),
        sheer = { base: mix(c.base, col('#e6c6bd'), k), shade: mix(c.shade, col('#b98f98'), k.mul(0.85)) };
      return {
        ...sewn(sheer, net.mul(band.oneMinus()), ['#1c2632', '#151c28'], 0.85),
        lit: max(dots, ways.mul(0.75)).mul(F),
        dark: all(P, [
          [-1.0, -8.2, -0.58, -8.36, 0.018, 0.02],
          [-0.42, -8.62, -0.87, -8.74, 0.018, -0.02],
          [0.94, -8.32, 0.5, -8.5, 0.018, -0.02],
          [0.36, -8.75, 0.84, -8.87, 0.018, 0.02],
        ]).mul(F),
      };
    }),
    { ink: DARK },
  );

  // ---- two straps round her right thigh that hold a small leather case; the lower one carries a stone and a short ribbon
  {
    const s = -1,
      L = lower(0.35),
      b = LIMB[s].thigh,
      mid = (y) => {
        const t = clamp((y - b.A.y) / b.d.y);
        return V(b.A.x + b.d.x * t, y, b.A.z + b.d.z * t + 0.1 * Math.sin(t * Math.PI));
      },
      strap = (y0, w, tilt) => {
        const c = (p) => {
          const m = mid(p.y),
            a = Math.atan2(p.x - m.x, p.z - m.z);
          return w - Math.abs(p.y - y0 - tilt * Math.sin(a + 0.4));
        };
        add(
          skinOf(L, {
            box: [
              [-1.6, y0 - 0.45, -1],
              [-0.16, y0 + 0.45, 1.05],
            ],
            cell: 0.036,
            off: 0.055,
            cut: (p) => Math.min(c(p), -0.17 - p.x),
            lip: 0.04,
            calm: L,
            paint: (p) => ({ aux: [c(p), 0, 0, 0] }),
          }),
          stuff(null, ({ aux }) => ({ ...dye(TEAL, GOLD, over(float(0.026).sub(aux.x))), ink: line(aux.x.sub(0.026), 0.004) }), { one: true }),
        );
      };
    strap(-6.92, 0.085, 0.05);
    strap(-7.3, 0.06, -0.03);
    const put = (a, y, off) => {
        const m = mid(y);
        return onto(L, V(m.x + Math.sin(a) * 0.7, y, m.z + Math.cos(a) * 0.7), off, 8);
      },
      out = (a) => V(Math.sin(a), 0.02, Math.cos(a)),
      aC = -0.62,
      c = put(aC, -7.1, 0.12),
      N = out(aC),
      H = V(N.z, 0, -N.x);
    const box = (w, h, d, sink, e = 0.32) =>
      sheet(18, 48, (v, u) => {
        const a = u * TAU,
          pw = (x) => Math.sign(x) * Math.abs(x) ** e,
          y = Math.cos(v * Math.PI),
          r = Math.sin(v * Math.PI) ** e;
        const p = c
          .clone()
          .addScaledVector(H, pw(Math.sin(a)) * w * r)
          .addScaledVector(N, pw(Math.cos(a)) * d * r + sink)
          .add(V(0, pw(y) * h, 0));
        p.aux = [0, pw(y) * h, pw(Math.sin(a)) * w * r, 0];
        return p;
      });
    add(
      box(0.17, 0.23, 0.07, 0),
      stuff(null, ({ aux }) => {
        const flap = aux.y.sub(abs(aux.z).mul(0.7)).add(0.03),
          g = line(flap, 0.012);
        return {
          base: mix(mix(col('#2f7472'), col(JADE[0]), over(flap)), col(GOLD[0]), g),
          shade: mix(mix(col('#1b474c'), col(JADE[1]), over(flap)), col(GOLD[1]), g),
        };
      }),
      { ink: DARK },
    );
    add(
      star(
        c
          .clone()
          .addScaledVector(N, 0.075)
          .add(V(0, -0.03, 0)),
        0.065,
        N,
        { long: 1.2, h: 0.025 },
      ),
      gold(),
      { ...G, k: 0.5 },
    );
    const k = put(0.42, -7.29, 0.075),
      n = out(0.42);
    lucky(k, n, 0.13, { stem: true, line: 0.6 });
  }

  // ---- shorts: ivory, a little wide at the hem, open in a notch at the side
  const legIn = (p) => (p.x > spine(p.y) ? 1 : -1),
    rim = (p) => {
      const s = legIn(p),
        b = LIMB[s].thigh,
        t = clamp((p.y - b.A.y) / b.d.y),
        a = Math.atan2(s * (p.x - b.A.x - b.d.x * t), p.z - b.A.z - b.d.z * t - 0.05);
      return -6.14 - 0.03 * p.x + 0.34 * bell(a, Math.PI / 2, 0.42) + 0.08 * bell(a, -Math.PI / 2, 0.6);
    },
    wideOut = (p) => {
      const s = legIn(p),
        b = LIMB[s].thigh,
        t = clamp((p.y - b.A.y) / b.d.y);
      return smooth(-0.75, 0.25, Math.sin(Math.atan2(s * (p.x - b.A.x - b.d.x * t), p.z - b.A.z - b.d.z * t)));
    },
    shorts = (p) => Math.min(-4.05 - p.y, p.y - rim(p));
  const crimp = (p) => {
    const s = legIn(p),
      b = LIMB[s].thigh,
      t = clamp((p.y - b.A.y) / b.d.y);
    return fold(Math.atan2(p.x - b.A.x - b.d.x * t, p.z - b.A.z - b.d.z * t) * 8 + s);
  };
  const PANTS = lower(0.35),
    two = (x, y, z) => Math.max(PANTS(x, y, z), (-5.62 - y) * 0.5 - Math.abs(x - spine(-6))); // two legs, parted by a wedge
  add(
    skinOf(two, {
      box: [
        [-1.95, -6.8, -1.55],
        [1.6, -3.95, 1.1],
      ],
      cell: 0.042,
      off: 0.05,
      cut: shorts,
      lip: 0.06,
      calm: (x, y, z) =>
        0.35 * HIPS(x, y, z) +
        0.65 *
          lerp(
            hyp((x - spine(y)) * 0.75, z + 0.1),
            round2(x, y, z),
            smooth(-5.3, -6.2, y),
          ) /* broad calm shades: every hollow made a stain on the white */,
      bump: (x, y, z) => {
        if (y > -5.6) return 0;
        const p = V(x, y, z),
          m = smooth(-5.75, -6.4, y) * wideOut(p);
        return 0.03 * m * (crimp(p) - 0.7);
      },
      paint: (p) => {
        const s = legIn(p),
          b = LIMB[s].thigh,
          t = clamp((p.y - b.A.y) / b.d.y);
        return {
          aux: [shorts(p), Math.atan2(s * (p.x - b.A.x - b.d.x * t), p.z - b.A.z - b.d.z * t) * 0.62, p.y - rim(p), 0],
          free: smooth(-5.9, -6.4, p.y) * (1 - crimp(p)),
        };
      },
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const g = max(over(float(0.055).sub(aux.x)), line(aux.x.sub(0.115), 0.007)),
          x = P.x.add(0.02);
        const leg = step(P.y.mul(0).add(spine(-6)), P.x),
          sg = leg.mul(2).sub(1),
          axis = (k) => {
            const at = (s) => {
              const b = LIMB[s].thigh;
              return P.y.sub(b.A.y).div(b.d.y).clamp(0, 1).mul(b.d[k]).add(b.A[k]);
            };
            return mix(at(-1), at(1), leg);
          },
          turn = atan(sg.mul(P.x.sub(axis('x'))), P.z.sub(axis('z'))).mul(0.62),
          v = vine(turn /* reckoned here and not kept in the net: across the place where the angle jumps it was torn */, aux.z.sub(0.29), {
            len: (0.62 * TAU) / 9,
            amp: 0.026,
            leaf: 0.115,
            thin: 0.009,
          }),
          pocket = line(P.y.add(4.78).add(abs(P.x.add(0.05)).sub(0.75).mul(0.55)), 0.012)
            .mul(step(0.52, abs(P.x.add(0.05))))
            .mul(step(-0.1, P.z))
            .mul(step(abs(P.x.add(0.05)), 1.12));
        const pin = print(turn, P.y, { far: 0.115, r: 0.0125 })
          .mul(over(aux.x.sub(0.15)))
          .mul(over(aux.z.sub(0.4)));
        return {
          ...sewn(dye(IVORY, GOLD, max(max(g, pocket), v.mul(0.85))), pin, ['#8fb9ab', '#7f97a8'], 0.75),
          dark: max(
            inFold(0.72),
            all(P, [
              [-0.36, -5.75, -0.95, -5.45, 0.026, 0.03],
              [-0.38, -5.98, -0.9, -5.85, 0.022, 0.02],
              [-0.2, -5.78, 0.4, -5.55, 0.026, -0.03],
              [-0.18, -6.0, 0.36, -5.95, 0.022, -0.02],
              [-0.3, -4.75, -0.27, -5.75, 0.02, 0.01],
            ]).mul(step(0, P.z)),
          ),
          ink: max(line(aux.x.sub(0.055), 0.004).mul(0.7), line(x, 0.005).mul(step(0, P.z)).mul(step(P.y, -4.3)).mul(step(-5.75, P.y)).mul(0.6)),
        };
      },
      { one: true, soft: true },
    ),
    { ink: PALE },
  );

  // ---- how loose things hang round her hips: out over the hip, then down and slowly wider
  const nA = 96,
    nY = 40,
    yA = -3.75,
    TOPP = -4.12,
    yB = -5.25,
    GR = Array.from({ length: (nA + 1) * (nY + 1) }, (_, i) => {
      const p = ring(HIPS, ((i % (nA + 1)) / nA) * TAU, lerp(yA, yB, Math.floor(i / (nA + 1)) / nY), 0.07);
      return hyp(p.x - spine(p.y), p.z + 0.08);
    });
  const hipR = (a, y) => {
    const u = ((((a / TAU) % 1) + 1) % 1) * nA,
      v = clamp((y - yA) / (yB - yA)) * nY,
      i = Math.min(nA - 1, u | 0),
      j = Math.min(nY - 1, v | 0),
      q = (k, l) => GR[(j + l) * (nA + 1) + i + k];
    return lerp(lerp(q(0, 0), q(1, 0), u - i), lerp(q(0, 1), q(1, 1), u - i), v - j);
  };
  const HP = (a, y, off = 0) => {
    const w = Math.max(0, yB - y),
      r =
        hipR(a, y) +
        off +
        0.25 * w ** 0.95 * (0.7 + 0.3 * Math.abs(Math.sin(a))) * (1 - 0.45 * Math.max(0, -Math.cos(a))) /* behind her they fall nearly straight */,
      cx = spine(Math.max(y, yB));
    return V(cx + r * Math.sin(a), y, -0.08 + r * Math.cos(a));
  };
  cloth.hang('tail', (i, y) => HP((i / NETS.tail.cols) * TAU, y, 0.12));
  const net = (a, y) => [(a / TAU) * NETS.tail.cols, down('tail', y)];

  // ---- the petals from the belt. a: where they hang (degrees, 0 front, 90 her left), h: half their breadth, l: their length, o: how far out they lie
  const shape = curve([
      [0, 0.7],
      [0.2, 0.86],
      [0.5, 1],
      [0.72, 0.84],
      [0.9, 0.42],
      [1, 0.03],
    ]),
    petal = (a, h, l, o, mat, ink = DEEP) => {
      const A = (a * Math.PI) / 180,
        W = (h * Math.PI) / 180,
        aOf = (u, v) => A + (u * 2 - 1) * W * shape(v),
        hill = (u) => fold((u * 2 - 1) * 5.2 + a),
        SF = (u, v) => {
          const x = u * 2 - 1;
          return HP(
            aOf(u, v),
            TOPP - v * l,
            0.03 +
              (o - 0.03) * smooth(-0.12, 0.3, v * l) +
              0.13 * (hill(u) - 0.4) * smooth(0.06, 0.5, v) -
              0.05 * x * x +
              0.12 * smooth(0.6, 1, v) ** 2,
          );
        };
      add(
        panel(SF, {
          rows: 80,
          cols: 40,
          thick: 0.032,
          out: (p) => V(p.x - spine(-5), 0, p.z + 0.08),
          dent: (u, v) => (1 - hill(u)) * 1.12 * smooth(0.1, 0.4, v) * smooth(1, 0.8, v),
          net: (u, v, p) => net(aOf(u, v), p.y),
        }),
        mat,
        { net: 'tail', ink },
      );
    };
  const LOW = stuff('tail', silk(TEAL, MINT, { from: 0.35, to: 1, sown: 0.75 })),
    HIGH = stuff('tail', silk(IVORY, MINT, { from: 0.55, to: 1.05, sown: 0.35, lining: [JADE, MINT] })),
    CAP = stuff('tail', silk(JADE, MINT, { from: 0.3, to: 1.1, sown: 0.5 }));
  petal(112, 23, 3.3, 0.08, LOW);
  petal(152, 25, 4.5, 0.08, LOW);
  petal(204, 25, 4.75, 0.08, LOW);
  petal(246, 23, 3.5, 0.08, LOW);
  petal(130, 21, 2.9, 0.2, HIGH, PALE);
  petal(178, 23, 3.7, 0.2, HIGH, PALE);
  petal(228, 21, 3.0, 0.2, HIGH, PALE);
  petal(96, 15, 1.45, 0.3, CAP);
  petal(152, 17, 1.6, 0.3, CAP);
  petal(206, 17, 1.6, 0.3, CAP);
  petal(250, 14, 1.35, 0.27, CAP);
  // one narrow ribbon in front at her left, over the thigh
  petal(47, 8.5, 3.1, 0.12, LOW);
  petal(36, 6.5, 2.2, 0.17, HIGH, PALE);

  // ---- the belt, its star, and a fine chain that hangs lower on one side
  const out = (p) => V(p.x - spine(p.y), 0, p.z + 0.08);
  add(
    panel(
      (u, v) => {
        const a = lerp(-3.3, 3.3, u),
          y = -4.09 - 0.012 * Math.sin(a) - 0.06 * Math.cos(a) - (v - 0.5) * lerp(0.2, 0.3, bell(a, 0, 0.8));
        return HP(
          a,
          y,
          lerp(
            0.012,
            0.05 + 0.02 * smooth(0.5, 1.3, Math.abs(a)),
            smooth(0, 0.75, v),
          ) /* its upper edge lies on her, below it goes out over the petals: standing off all round it was a hoop */,
        );
      },
      { rows: 6, cols: 150, thick: 0.045, out, round: true },
    ),
    stuff(null, ({ aux }) => {
      const e = min(aux.y, aux.w.mul(0.25));
      return { ...dye(TEAL, GOLD, over(float(0.04).sub(e))), ink: line(e.sub(0.04), 0.004) };
    }),
  );
  {
    const c = HP(0.02, -4.2, 0.1),
      n = V(0, 0.12, 1);
    lucky(c, n, 0.175, { star: 0.33 });
  }
  {
    const way = (t) => {
      const a = lerp(-1.5, 1.35, t);
      return HP(a, -4.27 - 0.62 * Math.sin(t * Math.PI) ** 0.9 * (0.75 + 0.5 * t), 0.03 + 0.1 * smooth(0.7, 1.2, a) + 0.08 * smooth(1.1, 1.5, -a));
    };
    add(cord(way, 0.016, { rows: 110 }), gold(), { ...G, k: 0.4 });
    // what hangs from it, by turns: a cut drop in a gold frame with claws and a small star over it, and her clover with a bead under it
    const cut = (c, w, h, d, n) => {
      const { N, Y, X } = basis(n),
        K = 10,
        R = [
          [0.98, 0.1],
          [0.62, 0.6],
          [0.1, 0.95],
          [-0.42, 0.92],
          [-0.82, 0.5],
          [-1, 0.06],
        ],
        at = (a, [y, k], z = 1) =>
          c
            .clone()
            .addScaledVector(X, Math.sin(a) * w * k)
            .addScaledVector(Y, y * h)
            .addScaledVector(N, Math.cos(a) * d * (0.35 + 0.65 * k) * z),
        t = [];
      for (let r = 0; r < R.length - 1; r++)
        for (let i = 0; i < K; i++) {
          const o = (r % 2) * 0.5,
            a = ((i + o) / K) * TAU,
            b = ((i + 1 + o) / K) * TAU,
            m = ((i + 0.5 + o) / K) * TAU,
            m2 = ((i + 1.5 + o) / K) * TAU;
          t.push([at(a, R[r]), at(m, R[r + 1]), at(b, R[r])], [at(b, R[r]), at(m, R[r + 1]), at(m2, R[r + 1])]);
        }
      const pos = [],
        nor = [];
      for (const T of t) {
        const m = V().subVectors(T[1], T[0]).cross(V().subVectors(T[2], T[0])).normalize();
        for (const p of T) {
          pos.push(p.x, p.y, p.z);
          nor.push(m.x, m.y, m.z);
        }
      }
      const g = new THREE.BufferGeometry(),
        k = pos.length / 3;
      for (const [name, arr, q] of [
        ['position', pos, 3],
        ['normal', nor, 3],
        ['soft', nor, 3],
        ['aux', new Array(k * 4).fill(0), 4],
        ['more', Array.from({ length: k * 2 }, (_, i) => i % 2), 2],
        ['net', new Array(k * 2).fill(0), 2],
      ])
        g.setAttribute(name, new THREE.Float32BufferAttribute(arr, q));
      g.setIndex(pos.slice(0, k).map((_, i) => i));
      return g;
    };
    const stones = [],
      work = [];
    [0.12, 0.245, 0.37, 0.5, 0.63, 0.755, 0.88].forEach((t, i) => {
      const p = way(t),
        n = out(p).normalize(),
        { Y, X } = basis(n),
        at = (x, y, z = 0.03) => p.clone().addScaledVector(n, z).addScaledVector(X, x).addScaledVector(Y, y),
        loop = (cy, w, h, r, z = 0.03) =>
          cord(
            (q) => {
              const a = q * TAU;
              return at(Math.sin(a) * w, cy + Math.cos(a) * h, z);
            },
            r,
            { loop: true, rows: 22 },
          );
      work.push(loop(-0.03, 0.017, 0.026, 0.006));
      if (i % 2) {
        lucky(at(0, -0.135, 0.02), n, i === 3 ? 0.088 : 0.074, { line: 0.6 });
        work.push(
          cord((q) => at(0, -0.215 - 0.035 * q), 0.0045, { rows: 4 }),
          star(at(0, -0.272), 0.017, n, { long: 1.7, h: 0.012 }),
        );
        return;
      }
      const w = 0.044,
        h = 0.092,
        cy = -0.175;
      stones.push(cut(at(0, cy, 0.034), w, h, 0.032, n));
      const pear = (q) => {
        const a = q * TAU,
          C = Math.cos(a);
        return at(Math.sin(a) * (w + 0.008) * (C > 0 ? 1 - 0.62 * C ** 1.6 : 1 - 0.3 * C * C), cy - 0.006 + C * (h + 0.012), 0.028);
      };
      work.push(
        cord(pear, 0.0065, { loop: true, rows: 40 }),
        star(at(0, cy + h * 0.98, 0.05), 0.026, n, { long: 1.35, h: 0.014 }),
        ...[-1, 1].map((q) =>
          cord(
            (v) => at(q * (0.052 - 0.014 * v), cy - 0.02 - 0.012 * v, 0.03 + 0.03 * Math.sin(v * 2.2)),
            (v) => 0.0062 * (1 - 0.6 * v),
            { rows: 8 },
          ),
        ),
        star(at(0, cy - h - 0.024), 0.0125, n, { long: 1.5, h: 0.01 }),
      );
    });
    add(stones, gem(), { ...STONE, k: 0.45 });
    add(work, gold(), { ...G, k: 0.35 });
  }

  // ---- boots: one slim piece from under the knee to the toe, ivory, with a cuff drawn up to a point in front. The foot is dyed teal along a gold line that rises to a point up the instep and higher up the heel; round the ankle lies a fine gold chain with a stone, and at its outer side two small wings.
  // Nothing is put over the ankle: a second shoe on the boot made it thick there and hid the thin place that makes a leg look light. The foot has the parts of a real one: heel bone, sloping instep, ball, long almond toe.
  const SOLE = -12.5,
    TOE = { 1: V(0.4, 0, 0.92).normalize(), '-1': V(-0.2, 0, 0.98).normalize() },
    HIDE = ['#24666a', '#184852'],
    FOOT = 0.8,
    SLIMMER = 0.7; // how long and how broad the foot is
  for (const s of S) {
    // under: the arch, from the heel down to the ball, flat from there; HALF: half the breadth of the sole
    const under = curve([
        [-0.3, -11.78],
        [-0.04, -11.81],
        [0.12, -11.93],
        [0.3, -12.2],
        [0.44, -12.37],
        [0.58, -12.425],
        [0.95, -12.428],
        [1.3, -12.42],
      ]),
      HALF = curve([
        [-0.2, 0.04],
        [-0.16, 0.085],
        [-0.06, 0.12],
        [0.08, 0.115],
        [0.27, 0.115],
        [0.45, 0.178],
        [0.62, 0.194],
        [0.82, 0.172],
        [1.0, 0.122],
        [1.12, 0.07],
        [1.19, 0.018],
      ]),
      A = J.ankle[s],
      T = TOE[s],
      X = V(T.z, 0, -T.x),
      mn = (p, q, k) => {
        const h = Math.max(k - Math.abs(p - q), 0) / k;
        return Math.min(p, q) - h * h * k * 0.25;
      };
    const foot = (x, y, z, k) => {
      const dx = x - A.x,
        dz = z - A.z,
        f = (dx * T.x + dz * T.z) / FOOT,
        a = (dx * X.x + dz * X.z) / SLIMMER,
        seg = (f0, y0, r0, f1, y1, r1, flat) => {
          const u = clamp(((f - f0) * (f1 - f0) + (y - y0) * (y1 - y0)) / ((f1 - f0) ** 2 + (y1 - y0) ** 2)),
            r = lerp(r0, r1, u);
          return hyp((f - lerp(f0, f1, u)) * FOOT, y - lerp(y0, y1, u), a * flat * SLIMMER * 1.12) - r;
        };
      return Math.max(
        mn(
          mn(seg(0.03, -11.52, 0.09, 0.47, -12.22, 0.116, 1.05), seg(0.47, -12.26, 0.136, 1.1, -12.36, 0.066, 1.02), 0.26 * k),
          seg(0.0, -11.52, 0.088, -0.03, -11.71, 0.096, 1.1),
          0.12 * k,
        ),
        under(f) - y,
      );
    };
    const f = (x, y, z) => {
        const a =
          part.leg(s, x, y, z) -
          0.024 -
          0.045 * smooth(-9.36, -9.3, y) +
          0.05 * smooth(-10.85, -11.4, y); /* the foot takes over here: two shapes melted together at full size made the ankle swell */
        return y > -10.95 ? a : mn(a, foot(x, y, z, 1), 0.06);
      },
      round3 = (x, y, z) => mn(part.leg(s, x, y, z), foot(x, y, z, 2.2), 0.4);
    const mid = (y) => {
        const b = LIMB[s].shin,
          t = clamp((y - b.A.y) / b.d.y);
        return [b.A.x + b.d.x * t, b.A.z + b.d.z * t - 0.07 * Math.sin(t * Math.PI)];
      },
      ang = (p) => {
        const [a, b] = mid(p.y);
        return Math.atan2((p.x - a) * X.x + (p.z - b) * X.z, (p.x - a) * T.x + (p.z - b) * T.z);
      },
      topOf = (p) => -9.42 + 0.5 * bell(ang(p), 0, 0.62),
      cuffOf = (p) => -10.0 - 0.42 * bell(ang(p), 0, 0.5) - 0.2 * bell(Math.abs(ang(p)), Math.PI, 0.5);
    const bx = [Math.min(A.x, J.knee[s].x) - 0.65, Math.max(A.x, J.knee[s].x) + 0.85],
      calmLeg = (x, y, z) => {
        const [a, b] = mid(Math.max(y, -11.4)),
          k = smooth(-11.0, -11.5, y),
          h = hyp(x - a, z - b) - 0.17;
        return k ? lerp(h, round3(x, y, z), k) : h;
      },
      fwd = (p) => ((p.x - A.x) * T.x + (p.z - A.z) * T.z) / FOOT,
      aside = (p) => ((p.x - A.x) * X.x + (p.z - A.z) * X.z) / SLIMMER;
    // dyed(p): over 0 below the gold line. Seen from the side it runs from the point high behind the heel in one bow down to the ball and up again to a point on the instep
    // It is worked out for every pixel: carried by the points of the mesh the fine line came out in steps
    const dyed = (P) => {
      const edge = (d, w) =>
          mix(float(-11.02), float(-12.02), smoothstep(-0.2, 0.34, d).add(1e-4).pow(0.7)).add(
            exp(w.div(0.085).pow2().negate())
              .mul(0.62)
              .mul(smoothstep(0.16, 0.3, d))
              .mul(smoothstep(0.5, 0.95, d).oneMinus()),
          ),
        q = P.xz.sub(vec2(A.x, A.z)),
        d = dot(q, vec2(T.x, T.z)).div(FOOT).toVar(),
        w = dot(q, vec2(X.x, X.z)).div(SLIMMER).toVar(),
        h = 0.015,
        e = edge(d, w).toVar(),
        slope = vec2(
          edge(d.add(h), w)
            .sub(e)
            .div(h * FOOT),
          edge(d, w.add(h))
            .sub(e)
            .div(h * SLIMMER),
        );
      return e.sub(P.y).div(slope.dot(slope).add(1).sqrt());
    };
    add(
      skinOf(f, {
        box: [
          [bx[0], -12.6, -1.0],
          [bx[1], -8.6, 1.45],
        ],
        cell: 0.034,
        cut: (p) => topOf(p) - 0.12 - p.y,
        lip: 0.03,
        calm: calmLeg,
        paint: (p) => ({ aux: [ang(p), p.y, Math.sin(ang(p)) * s, fwd(p)], free: aside(p) }),
      }),
      stuff(
        null,
        ({ aux, P }) => {
          /* a fine gold line down the outside, with small leaves along it */ const D = dyed(P).toVar(),
            x = aux.x.sub(s * 1.25).mul(0.24),
            y = aux.y,
            w = smoothstep(-10.15, -10.35, y)
              .mul(smoothstep(-11.0, -10.9, y))
              .mul(step(0.4, aux.z)) /* not at the back, where the angle starts anew */,
            low = over(D),
            rim = max(line(D.sub(0.012), 0.013), line(D.sub(0.052), 0.0045)),
            c = dye(HIDE, JADE, smoothstep(0.45, 1.05, aux.w).mul(0.8)),
            up = sewn(
              dye(IVORY, GOLD, vine(y, x, { len: 0.3, amp: 0.018, leaf: 0.06 }).mul(w)),
              print(aux.x.mul(0.27), y, { far: 0.105, r: 0.0115 })
                .mul(step(abs(aux.x), 2.9))
                .mul(w.oneMinus().max(over(abs(x).sub(0.1)))),
              ['#8fb9ab', '#7f97a8'],
              0.6,
            );
          return {
            base: mix(mix(up.base, c.base, low), col(GOLD[0]), rim),
            shade: mix(mix(up.shade, c.shade, low), col(GOLD[1]), rim),
            ink: line(D.add(0.006), 0.004).mul(0.6),
          };
        },
        { soft: true, one: true },
      ),
      { ink: PALE },
    );
    {
      const c = (p) => Math.min((topOf(p) - p.y) * 0.85, (p.y - cuffOf(p)) * 0.8);
      add(
        skinOf(f, {
          box: [
            [bx[0], -10.7, -0.9],
            [bx[1], -8.7, 1.1],
          ],
          cell: 0.04,
          off: 0.035,
          cut: c,
          lip: 0.045,
          calm: calmLeg,
          paint: (p) => ({ aux: [c(p), ang(p) * 0.36, p.y - cuffOf(p), 0] }),
        }),
        stuff(
          null,
          ({ aux, P }) => {
            const g = max(over(float(0.05).sub(aux.x)), line(aux.x.sub(0.11), 0.007)),
              k = sewn(
                dye(TEAL, JADE, smoothstep(-9.2, -10.4, P.y)),
                print(aux.y, P.y, { far: 0.1, r: 0.0175, kind: 'diamond' })
                  .mul(over(aux.x.sub(0.14)))
                  .mul(over(aux.z.sub(0.4)))
                  .mul(step(abs(aux.y), 1.02)),
                MINT,
                0.5,
              ),
              q = vine(aux.y, aux.z.sub(0.28), { len: 0.34, amp: 0.02, leaf: 0.065 })
                .mul(over(aux.x.sub(0.13)))
                .mul(0.55);
            return {
              base: mix(mix(k.base, col(GOLD[0]), g), col(MINT[0]), q),
              shade: mix(mix(k.shade, col(GOLD[1]), g), col(MINT[1]), q),
              ink: line(aux.x.sub(0.05), 0.004),
            };
          },
          { one: true },
        ),
      );
    }
    {
      const [a, b] = mid(-9.35),
        c = onto(f, V(a + T.x * 0.5, -9.35, b + T.z * 0.5), 0.09, 8);
      add(star(c, 0.13, T, { long: 1.5, h: 0.03 }), gold(), G);
      add(shard(c.clone().addScaledVector(T, 0.03), 0.055, 0.12, 0.045, T), gem(), STONE);
    }
    // the chain round the ankle, a little lower in front, its stone, and the wings
    {
      const at = (a, y, off) =>
          onto(f, V(A.x + T.x * Math.cos(a) * 0.3 + X.x * Math.sin(a) * 0.3, y, A.z + T.z * Math.cos(a) * 0.3 + X.z * Math.sin(a) * 0.3), off, 8),
        yOf = (a) => -11.16 - 0.1 * Math.cos(a);
      add(
        cord((t) => at(t * TAU, yOf(t * TAU), 0.014), 0.0135, { loop: true, rows: 60 }),
        gold(),
        { ...G, k: 0.45 },
      );
      const n = T.clone()
          .add(V(0, 0.4, 0))
          .normalize(),
        c = at(0, yOf(0) - 0.015, 0.03);
      add(star(c, 0.06, n, { long: 1.35, h: 0.02 }), gold(), { ...G, k: 0.5 });
      add(shard(c.clone().addScaledVector(n, 0.018), 0.028, 0.058, 0.024, n), gem(), { ...STONE, k: 0.5 });
      const o = X.clone().multiplyScalar(s),
        root = at(s * 1.75, -11.17, 0.02),
        back = T.clone().negate();
      add(
        [
          [0.4, 0.062, 1.15],
          [0.31, 0.055, 0.5],
          [0.21, 0.045, -0.05],
        ].map(([l, w, rise], i) =>
          leaf(
            root
              .clone()
              .addScaledVector(o, 0.012 * (2 - i))
              .add(V(0, -0.028 * i, 0)),
            back
              .clone()
              .multiplyScalar(0.8)
              .add(V(0, rise, 0))
              .addScaledVector(o, 0.28),
            o.clone().add(V(0, 0.1, 0)),
            l,
            w,
            { bow: 0.05, h: 0.014 },
          ),
        ),
        stuff(null, ({ aux }) => ({ ...dye(IVORY, GOLD, max(over(float(0.013).sub(aux.x)), over(float(0.24).sub(aux.w)))) }), {
          one: true,
          edge: -0.05,
        }),
        { ink: GOLDINK, k: 0.5 },
      );
      add(
        sheet(8, 12, (v, u) => {
          const t = v * Math.PI,
            a = u * TAU,
            r = 0.034;
          return root
            .clone()
            .addScaledVector(o, 0.03 + r * 0.7 * Math.cos(t))
            .addScaledVector(V(0, 1, 0), r * Math.sin(t) * Math.cos(a) - 0.02)
            .addScaledVector(T, r * Math.sin(t) * Math.sin(a));
        }),
        gem(),
        { ...STONE, k: 0.5 },
      );
    }
    // a thin sole that follows the arch, and a slim heel under hers, drawn in below the seat and a little wider again on the floor
    const at = (d, a, y) => V(A.x + T.x * d * FOOT + X.x * a * SLIMMER, y, A.z + T.z * d * FOOT + X.z * a * SLIMMER),
      pw = (x, e) => Math.sign(x) * Math.abs(x) ** e;
    const low = (d) => lerp(under(d) - 0.03, SOLE + 0.075 * smooth(0.95, 1.25, d) ** 2, smooth(0.3, 0.5, d)),
      sole = sheet(64, 32, (v, u) => {
        const d = lerp(-0.195, 1.2, v),
          a = u * TAU,
          k = v === 0 || v === 1 ? 0 : 1,
          y = pw(Math.sin(a), 0.4) * 0.5 + 0.5,
          p = at(d, (HALF(d) + 0.022) * k * pw(Math.cos(a), 0.5), lerp(low(d), under(d) + 0.02, k ? y : 0.5));
        p.aux = [0, under(d) + 0.02 - p.y, d, 0];
        return p;
      });
    const heel = sheet(30, 32, (v, u) => {
      const a = u * TAU,
        h = clamp((v - 0.04) / 0.92),
        k = v === 0 || v === 1 ? 0 : 1,
        r = lerp(0.122, 0.036, smooth(0, 0.5, h) ** 0.7) + 0.016 * smooth(0.75, 1, h),
        c = pw(Math.cos(a), 0.85),
        p = at(
          lerp(-0.035, -0.1, smooth(0, 0.6, h)) + 0.045 * smooth(0.5, 1, h) + r * k * c,
          r * k * pw(Math.sin(a), 0.85),
          lerp(-11.79 - 0.09 * Math.max(0, c) * k, SOLE, h),
        );
      p.aux = [0, p.y - SOLE, 0, 0];
      return p;
    });
    add(
      sole,
      stuff(null, ({ aux }) => {
        const g = over(float(0.022).sub(aux.y));
        return { base: mix(col('#17383f'), col(GOLD[0]), g), shade: mix(col('#0e252b'), col(GOLD[1]), g), ink: line(aux.y.sub(0.022), 0.004) };
      }),
      { ink: DARK, k: 0.7 },
    );
    add(
      heel,
      stuff(null, ({ aux }) => dye(HIDE, GOLD, max(over(float(0.075).sub(aux.y)), line(aux.y.sub(0.11), 0.005)))),
      { ink: DARK, k: 0.7 },
    );
  }

  // ---- hands: bare, slim and soft; their shape is in hand.js. The glove ends at the wrist in a narrow gold band; a half glove over the palm, with a chain to a ring, was a lump behind the hand.
  for (const s of S) {
    const H = HAND[s],
      { W, F, D, IN, Z, pt, palm, fingers, palmOf, whole, grown } = H;
    toon.mode(s > 0 ? 'left' : 'hand');
    const boxOf = (B, m) => {
        const lo = V(9, 9, 9),
          hi = V(-9, -9, -9);
        for (const { a, b } of B)
          for (const q of [a, b]) {
            lo.min(q);
            hi.max(q);
          }
        return [lo.addScalar(-m).toArray(), hi.addScalar(m).toArray()];
      },
      axis = H.bone(pt(-0.2, 0, -0.02), pt(0.95, 0, 0.12), 0, 0),
      calm = (x, y, z) => 0.34 * whole(x, y, z) + 0.66 * H.far(axis, x, y, z),
      start = (p) => V().subVectors(p, W).dot(F) + 0.045;
    // every finger is a surface of its own that grows out of the same palm: so each has its own clean outline, also where two lie side by side. net: which finger, and how far along it in joints
    add(
      skinOf(palmOf, { box: boxOf(palm, 0.14), cell: 0.02, calm, cut: start, lip: 0, paint: () => ({ aux: [0, -1, 0, 0], net: [-1, 0] }) }),
      toon.hand(),
      { ink: '#8d5a52', k: 0.55 },
    );
    add(
      fingers.map((f, i) =>
        skinOf(grown[i], {
          box: boxOf(f.bones, 0.08),
          cell: 0.0115,
          calm,
          cut: start,
          lip: 0,
          paint: (p) => {
            const tip = f.bones[f.bones.length - 1],
              n = f.bones[f.bones.length - 2].w.clone().add(tip.w).normalize(),
              back = IN.clone().negate();
            if (f.thumb) back.lerp(Z, 0.75);
            back.addScaledVector(n, -back.dot(n)).normalize();
            const v = V().subVectors(p, tip.b),
              u = v.dot(n),
              side = v.dot(V().crossVectors(n, back)),
              up = v.dot(back),
              k = f.thumb ? 1.12 : 1;
            return {
              aux: [0, Math.min(1 - hyp((u + 0.022) / (0.044 * k), side / (0.0215 * k)), up * 40), smooth(-0.17, 0.02, u), 0],
              net: [i, H.joint(f, p)],
            };
          },
        }),
      ),
      toon.hand(),
      { ink: '#8d5a52', k: 0.55 },
    );
    // a plain ring on the middle finger
    {
      const f = fingers[1],
        B = f.bones[2],
        u = B.w.clone().normalize(),
        x1 = IN.clone().negate().addScaledVector(u, IN.dot(u)).normalize(),
        x2 = V().crossVectors(u, x1),
        c = B.a.clone().addScaledVector(B.w, 0.5),
        r = B.r0 + 0.0015;
      add(
        cord(
          (t) =>
            c
              .clone()
              .addScaledVector(x1, r * Math.cos(t * TAU))
              .addScaledVector(x2, r * Math.sin(t * TAU)),
          0.0085,
          { loop: true, rows: 40, net: () => [1, 0.5] },
        ),
        gold(),
        { ...G, k: 0.35 },
      );
    }
    {
      const n = V(0, 0, 1).addScaledVector(F, -F.z).normalize(),
        m = V().crossVectors(F, n),
        at = W.clone().addScaledVector(F, -0.045);
      add(
        [
          [0, 0.0145],
          [-0.055, 0.0075],
        ].map(([d, r]) =>
          cord(
            (t) => {
              const a = t * TAU,
                k = 0.124 - d * 0.03;
              return at
                .clone()
                .addScaledVector(F, d)
                .addScaledVector(n, k * Math.cos(a))
                .addScaledVector(m, k * Math.sin(a));
            },
            r,
            { loop: true, rows: 56, net: () => [-1, 0] },
          ),
        ),
        gold(),
        { ...G, k: 0.5 },
      );
    }
    toon.mode('body');
  }
  return parts;
}
