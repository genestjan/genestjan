// What Claude wears: someone who works late and likes it. A short cream jacket with a hood, worn open over a dark high-necked suit; long dark gloves, dark shorts under a pleated half skirt that is open in front, a long orange ribbon behind, dark stockings and boots.
// What holds it all together is one thing: orange lines. They set out from the burst at her throat, fan down over her waist, run round every hem, up the stockings and down the boots.
// Built like the other wardrobe (../body.js): fitted pieces are the shape of her body a little larger, cut with clean edges; loose ones hang from it.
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
  positionGeometry,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
} from 'three/tsl';
import { TAU, V, clamp, cord, curve, lerp, merge, panel, sheet, smooth } from '../build.js';
import { J, LIMB, lower, onto, part, ring, skinOf, slope, spine, upper } from '../flesh.js';
import { NETS, down } from '../cloth.js';
import { HAND } from '../hand.js';
import { col, line, over } from '../toon.js';
import { burstShape, mascotPaint, mascotShape } from './mascot.js';
import { PULSE } from '../pulse.js';

const S = [1, -1],
  bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2)),
  hyp = Math.hypot,
  fold = (x) => Math.abs(Math.sin(x / 2)); // fold: 0 in the valley, 1 on the hill
const CREAM = ['#fbf2e4', '#cfb7b2'],
  COAL = ['#3b3031', '#251c21'],
  SOOT = ['#2f2729', '#1f181d'],
  COCOA = ['#6b4038', '#472a2c'],
  ORANGE = ['#f08047', '#bb5230'],
  AMBER = ['#ffcb8d', '#dd9666'],
  PALE = '#8f6f6b',
  DARK = '#140d10',
  DEEP = '#2a1716',
  RUST = '#5a2318';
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

export function createOutfit(toon, cloth) {
  const { stuff, plain, gold } = toon,
    GOLD = ORANGE,
    parts = [];
  let mode = 'body';
  const set = toon.mode,
    add = (geo, mat, { net = null, ink = DARK, k = 1 } = {}) => parts.push({ geo: Array.isArray(geo) ? merge(geo) : geo, mat, net, ink, k, mode });
  toon = Object.assign(Object.create(toon), {
    mode: (m) => {
      mode = m;
      set(m);
    },
  }); // mode: 'arm', 'hand' and 'left' move with her arms (arm.js)
  const G = { ink: RUST, k: 0.6 };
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
  // A signal runs along the orange lines: it leaves the burst at her throat and goes down through everything she wears, down her arms and to her boots, one after the other, brighter with the bass. way: how far along; it has a sharp head and a tail
  const runs = (way, id = 0, gap = 3.1) =>
      smoothstep(0.7, 1, fract(way.div(gap).sub(toon.U.time.mul(0.34)).add(id)))
        .mul(PULSE.cone.max(0).mul(0.5).add(0.85))
        .min(1),
    HOT = '#ffe6b8';
  const alive = (c, k, way, id = 0) => {
    const h = runs(way, id).mul(k),
      d = dye(c, ORANGE, k);
    return { base: mix(d.base, col(HOT), h.mul(0.85)), shade: mix(d.shade, col('#ffb877'), h.mul(0.85)), lit: h.mul(0.55) };
  };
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
        l = lining || [COAL, COCOA],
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

  // Claude's burst, drawn on the cloth: rays of unequal length round a middle
  const burst = (x, y, r, thin = 0.075) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * TAU + [0.05, -0.06, 0.03, 0.07, -0.04, 0.02][i % 6],
        l = r * [1, 0.86, 0.95, 0.82, 1.02, 0.88, 0.97][i % 7],
        u = x.mul(Math.sin(a)).add(y.mul(Math.cos(a))),
        v = abs(x.mul(Math.cos(a)).sub(y.mul(Math.sin(a))));
      return min(float(thin * r).sub(v), min(float(l).sub(u), u));
    }).reduce((a, b) => max(a, b));
  // two or three lines side by side, the first the strongest. d: how far from an edge
  const trio = (d, at = 0.1, w = 0.012, gap = 0.05) =>
    max(line(d.sub(at), w), max(line(d.sub(at + gap), w * 0.55), line(d.sub(at + gap * 1.75), w * 0.3)));

  // ---- her arms where the sleeve lets them be seen, and how far a place at her shoulder goes with the arm when it is raised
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
        cut: (p) => Math.min((p.x * s > 0 ? 1 : -1) * 9, arm(p) + 0.1, 0.8 - alongArm(s, p)),
        lip: 0,
      }),
      toon.skin(),
      { ink: '#8d5a52', k: 0.8 },
    );
  }
  toon.mode('body');

  // ---- the suit: dark, with a high neck. From the burst at her throat seven lines run down and open like a fan. They are a small brain: knots sit on them, links go across from line to line, and signals run down through all of it
  const suitCut = (p) => Math.min(-1.27 + 0.05 * p.z - p.y, -arm(p), p.y + 4.6);
  add(
    skinOf(SUIT, {
      box: [
        [-1.45, -4.7, -1.0],
        [1.45, -1.05, 1.0],
      ],
      cell: 0.032,
      off: 0.032,
      cut: suitCut,
      lip: 0.03,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.8, z + 0.1),
      paint: (p) => ({ aux: [suitCut(p), p.x - spine(p.y), 0, 0], ink: p.y > -1.6 ? 0.25 + 0.75 * smooth(0.02, 0.1, suitCut(p)) : 1 }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const low = P.y.negate(),
          x = abs(aux.y),
          front = step(0, P.z),
          wide = float(0.05)
            .add(smoothstep(1.7, 2.4, low).mul(0.058))
            .add(smoothstep(2.8, 4.35, low).pow(1.4).mul(0.125))
            .toVar(),
          fan = [0, 1, 2, 3]
            .map((i) => line(x.sub(wide.mul(i)), [0.011, 0.0095, 0.007, 0.0045][i]))
            .reduce((a, b) => max(a, b))
            .mul(over(low.sub(1.66)))
            .mul(front),
          collar = max(over(float(0.05).sub(aux.x)), line(low.sub(1.6), 0.007)),
          back = line(aux.y, 0.007)
            .mul(front.oneMinus())
            .mul(over(low.sub(1.6))),
          HIGH1 = 0.3,
          X = aux.y.div(wide).toVar(),
          Y = low.sub(1.74).div(HIGH1).toVar(),
          hash = (a, b, j) => fract(sin(dot(vec2(a, b), vec2(127.1, 311.7)).add(j * 17.3)).mul(43758.5)),
          cu = floor(X),
          cv = floor(Y),
          fu = fract(X),
          fv = fract(Y),
          thin1 = float(1).div(length(vec2(float(1).div(wide), 1 / HIGH1))),
          lean = step(0.5, hash(cu, cv, 1)),
          across = mix(fu.sub(fv), fu.add(fv).sub(1), lean).mul(thin1),
          here1 = front.mul(over(low.sub(1.74))),
          fine = max(fwidth(low), fwidth(aux.y)).mul(0.8).max(1e-4) /* where a cell ends the number jumps: its own slope drew a line there */,
          link = smoothstep(fine, fine.negate(), abs(across).sub(0.0042))
            .mul(step(hash(cu, cv, 2), 0.72))
            .mul(step(x, wide.mul(3)))
            .mul(here1)
            .toVar(),
          ru = floor(X.add(0.5)),
          rv = floor(Y.add(0.5)),
          knot = length(vec2(X.sub(ru).mul(wide), Y.sub(rv).mul(HIGH1))),
          is = step(hash(ru, rv, 3), 0.62)
            .mul(step(abs(ru), 3.2))
            .mul(here1)
            .mul(step(0.5, rv)),
          size = hash(ru, rv, 4).mul(0.009).add(0.0155),
          knots = over(size.sub(knot)).mul(is).toVar(),
          flash = runs(low, fract(sin(ru.mul(12.9898)).mul(43758.5)), 1.7),
          flash2 = runs(low, hash(cu, 7, 5), 1.7),
          flashAt = runs(rv.mul(HIGH1).add(1.74), fract(sin(ru.mul(12.9898)).mul(43758.5)), 1.7),
          hot = max(max(fan.mul(flash), link.mul(flash2)), knots.mul(flashAt.mul(1.3).min(1))).toVar(),
          k = max(max(collar, link.mul(0.72)), max(max(fan, knots), back)),
          rib = line(fract(x.mul(11)).sub(0.5), 0.09)
            .mul(step(2.6, low))
            .mul(0.25),
          c = dye(COAL, COCOA, smoothstep(3.3, 4.6, low).mul(0.45));
        return {
          base: mix(mix(mix(c.base, col(SOOT[0]), rib), col(ORANGE[0]), k), col('#fff0cf'), hot),
          shade: mix(mix(mix(c.shade, col(SOOT[1]), rib), col(ORANGE[1]), k), col('#ffc48a'), hot),
          lit: hot.mul(0.8),
          dark: all(P, [
            [-0.55, -3.75, -0.2, -3.9, 0.02, 0.02],
            [0.45, -3.8, 0.12, -3.92, 0.02, -0.02],
          ]).mul(front),
        };
      },
      { one: true },
    ),
  );
  {
    const t = onto(SUIT, V(0, -1.46, 0.3), 0.032),
      m = slope(SUIT, t).normalize();
    add(burstShape(t.addScaledVector(m, 0.02), m, 0.135, { h: 0.2, thin: 0.1 }), gold(), { ...G, k: 0.45 });
  }

  // ---- the jacket: short and square, worn open
  const openAt = curve([
      [-1.4, 0.34],
      [-1.9, 0.42],
      [-2.4, 0.4],
      [-2.9, 0.33],
      [-3.4, 0.4],
    ]),
    neckAt = (p) => (p.y > -2.2 ? hyp(p.x, (p.z + 0.19) * 0.94) - 0.47 + 9 * smooth(-1.75, -2.1, p.y) : 9),
    gap = (p) => (Math.abs(p.x - 0.03) - openAt(p.y)) * 0.95 + 1.6 * smooth(0.02, -0.4, p.z),
    hemAt = (p) => lerp(-3.5, -3.36, smooth(-0.3, 0.3, p.z)) + 0.05 * Math.cos((p.x - 0.03) * 2.4),
    soft3 = (a, b, k = 0.09) => {
      const h = Math.max(k - Math.abs(a - b), 0) / k;
      return Math.min(a, b) - h * h * k * 0.25;
    },
    jacket = (p) => Math.min(soft3((p.y - hemAt(p)) * 0.95, gap(p)), neckAt(p) - 0.07, 0.1 - arm(p));
  add(
    skinOf(COAT, {
      box: [
        [-1.45, -3.95, -1.3],
        [1.45, -1.3, 1.25],
      ],
      cell: 0.031,
      off: 0.12,
      cut: jacket,
      lip: 0.06,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.75, z + 0.3) * 0.64 + 0.42 * COAT(x, y, z),
      paint: (p) => ({ aux: [Math.min(soft3((p.y - hemAt(p)) * 0.95, gap(p)), neckAt(p) - 0.07), (p.y - hemAt(p)) * 0.95, 0.1 - arm(p), 0] }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const front = step(0.05, P.z),
          behind = front.oneMinus(),
          hem = max(over(float(0.05).sub(aux.x)), max(line(aux.x.sub(0.1), 0.0075), line(aux.x.sub(0.13), 0.004))),
          seam = over(float(0.05).sub(aux.z)),
          X = P.x.sub(0.03),
          yoke = max(line(P.y.add(2.52).add(abs(X).mul(0.1)), 0.008), line(P.y.add(2.56).add(abs(X).mul(0.1)), 0.004))
            .mul(front)
            .mul(over(abs(X).sub(0.5))),
          pocket = max(line(P.y.add(3.02).sub(abs(X).sub(0.75).mul(0.35)), 0.013), 0)
            .mul(front)
            .mul(over(float(0.15).sub(abs(abs(X).sub(0.76))))),
          mark = over(burst(X.sub(0.0), P.y.add(2.78), 0.36)).mul(behind),
          arcs = [0.47, 0.52, 0.55]
            .map((r, i) => line(length(vec2(X, P.y.add(2.78))).sub(r), [0.011, 0.0065, 0.0035][i]))
            .reduce((a, b) => max(a, b))
            .mul(behind)
            .mul(step(P.z, -0.2));
        const k = max(max(hem, seam), max(max(yoke, pocket), max(mark, arcs)));
        return {
          ...alive(CREAM, k, P.y.negate()),
          ink: line(aux.x.sub(0.05), 0.004).mul(0.6),
          dark: all(P, [
            [1.0, -2.3, 0.66, -2.45, 0.022, 0.03],
            [-1.0, -2.4, -0.66, -2.5, 0.022, -0.03],
            [0.95, -2.76, 0.62, -2.9, 0.018, 0.02],
            [-0.97, -2.8, -0.62, -2.95, 0.018, -0.02],
          ]).mul(step(0.1, P.z)),
        };
      },
      { one: true, soft: true },
    ),
    { ink: PALE },
  );
  // its sleeves are wide and end above the elbow; they go with her arm
  for (const s of S) {
    toon.mode(s < 0 ? 'shoulder' : 'body');
    const U = LIMB[s].upper,
      hemOf = (p) => (0.8 - 0.05 * Math.cos(round(s, 0, p)) - alongArm(s, p)) * U.l,
      A = (x, y, z) => part.arm(s, x, y, z),
      SLEEVE = (x, y, z) => {
        const k = smooth(0.26, 0.46, alongArm(s, Q1.set(x, y, z)));
        return k <= 0 ? COAT(x, y, z) : k >= 1 ? A(x, y, z) : lerp(COAT(x, y, z), A(x, y, z), k);
      } /* below the armpit it is a tube of its own */,
      Q1 = V(),
      crimp = (p) => fold(round(s, 0, p) * 5 + 1.2 * Math.sin(alongArm(s, p) * 5 + s));
    add(
      skinOf(SLEEVE, {
        box: armBox(s, -4.2, -1.3),
        cell: 0.034,
        off: 0.13,
        lip: 0.06,
        calm: COAT,
        cut: (p) => Math.min((p.x * s > 0 ? 1 : -1) * 9, Math.max(arm(p) + 0.02, (alongArm(s, p) - 0.4) * 1.4), hemOf(p)),
        bump: (x, y, z) => {
          const p = V(x, y, z),
            t = alongArm(s, p),
            out = smooth(-0.05, 0.3, arm(p));
          return out * (0.075 * smooth(0.15, 0.7, t) + 0.035 * smooth(0.25, 0.8, t) * (crimp(p) - 0.6));
        },
        paint: (p) => ({
          aux: [hemOf(p), round(s, 0, p), alongArm(s, p), held(s, p)],
          free: smooth(0.4, 0.85, alongArm(s, p)) * (1 - crimp(p)) * 0.8,
        }),
      }),
      stuff(
        null,
        ({ aux, P }) => {
          const way = roundArm(P, s, 14, 0.105)[0].mul(TAU / (14 * 0.105)),
            k = max(over(float(0.055).sub(aux.x)), max(line(aux.x.sub(0.11), 0.0085), max(line(aux.x.sub(0.145), 0.0045), 0))),
            off = sin(way.sub(s * 1.4)).mul(0.3),
            out = max(line(off, 0.012), line(off.add(0.045), 0.006))
              .mul(step(0, sin(way.sub(s * 1.4 - Math.PI / 2))))
              .mul(over(aux.x.sub(0.15))); /* by the sine: the angle itself jumps behind her arm and left a dotted line there */
          return { ...alive(CREAM, max(k, out), P.y.negate()), ink: line(aux.x.sub(0.055), 0.004).mul(0.6), dark: inFold(0.6) };
        },
        { one: true, soft: true },
      ),
      { ink: PALE },
    );
  }
  toon.mode('body');
  // the hood: it lies round her neck and falls to a soft point on her back. a: the way round, 0 behind; the section is a flat bag, its opening looks up
  {
    const END = 2.36,
      wideAt = (a) =>
        (0.115 + 0.2 * bell(a, 0, 1.15) + 0.17 * bell(a, 0, 0.42)) * Math.sqrt(Math.max(0, 1 - clamp((Math.abs(a) - END + 0.32) / 0.32) ** 2)),
      highAt = (a) => (0.075 + 0.085 * bell(a, 0, 1.0)) * Math.sqrt(Math.max(0, 1 - clamp((Math.abs(a) - END + 0.32) / 0.32) ** 2));
    const frames = Array.from({ length: 121 }, (_, i) => {
      const a = lerp(-END, END, i / 120),
        k = Math.abs(a),
        w = wideAt(a),
        y = -1.6 - 0.62 * smooth(1.35, END, k) - 0.02 * bell(a, 0, 0.8),
        r = lerp(0.6, 0.62, smooth(0.6, 1.6, k)),
        c = onto(COAT, V(spine(y) + Math.sin(a) * r * (k > 1.57 ? lerp(1, 1.0, k - 1.57) : 1), y, -0.17 - Math.cos(a) * r), 0.17, 8),
        n = slope(COAT, c)
          .normalize()
          .lerp(V(0, 1, 0), 0.25)
          .normalize(),
        t = V(0, -1, 0).addScaledVector(n, n.y).normalize(),
        away = V(Math.sin(a), 0, -Math.cos(a));
      t.lerp(away.addScaledVector(n, -away.dot(n)).normalize(), 0.5 * smooth(0.2, 1.5, k)).normalize();
      return { c, n, t, w, h: highAt(a) };
    });
    add(
      sheet(120, 40, (v, u) => {
        const f = frames[Math.round(v * 120)],
          th = u * TAU,
          C = Math.cos(th),
          Z = Math.sin(th),
          lid = v === 0 || v === 1 ? 0 : 1,
          sag = 0.5 + 0.5 * C;
        const p = f.c
          .clone()
          .addScaledVector(f.t, lid * (f.w * 0.72 + C * f.w))
          .addScaledVector(f.n, lid * f.h * (Z > 0 ? Z * (1.15 - 0.35 * sag) : Z * 0.7) + 0.02);
        p.aux = [th, C * f.w, (v - 0.5) * 2 * END, f.w];
        p.ink = 1;
        return p;
      }),
      stuff(
        null,
        ({ aux }) => {
          const up = sin(aux.x),
            rim = aux.y.div(aux.w.max(0.02)).add(0.42),
            inside = step(rim, 0).mul(step(-0.2, up)),
            edge = over(float(0.045).sub(abs(rim.mul(aux.w)).sub(0.0))).mul(step(-0.2, up)),
            low = max(line(aux.y.sub(aux.w.mul(0.62)), 0.008), line(aux.y.sub(aux.w.mul(0.62)).add(0.035), 0.004)).mul(step(0, up)),
            seam = line(aux.z.mul(0.5), 0.007).mul(over(rim.mul(aux.w).sub(0.045))),
            c = dye(CREAM, SOOT, inside);
          const k = max(edge, max(low, seam));
          return {
            base: mix(c.base, col(ORANGE[0]), k),
            shade: mix(c.shade, col(ORANGE[1]), k),
            ink: line(rim.mul(aux.w).sub(0.045), 0.004).mul(0.5),
          };
        },
        { one: true, soft: true },
      ),
      { ink: '#54393a' },
    );
    // two cords hang out of it in front, each with a metal end
    const way = (s) => (t) => {
      const y = lerp(-2.05, s > 0 ? -2.86 : -2.68, t),
        x = 0.03 + s * (0.47 + 0.05 * Math.sin(t * 2.6));
      return onto(COAT, V(x, y, 0.95), 0.155, 7);
    };
    add(
      S.map((s) => cord(way(s), 0.0165, { rows: 44 })),
      stuff(null, plain(...ORANGE), { one: true }),
      { ink: RUST, k: 0.5 },
    );
    add(
      S.map((s) => cord((t) => way(s)(0.93 + 0.11 * t), 0.026, { rows: 10, taper: 6 })),
      gold(),
      { ...G, k: 0.4 },
    );
  }

  // ---- long dark gloves; one line winds round the forearm twice, a second one keeps beside it
  for (const s of S) {
    toon.mode(s < 0 ? 'arm' : 'body');
    const U = LIMB[s].upper,
      F = LIMB[s].fore,
      A = (x, y, z) => part.arm(s, x, y, z),
      c = (p) => (alongArm(s, p) - 0.7) * U.l;
    add(
      skinOf(A, {
        box: armBox(s, -6.1, -2.4),
        cell: 0.036,
        off: 0.022,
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
          const A1 = roundArm(P, s, 14, 0.105),
            turn = fract(A1[1].mul(1.35).add(A1[0].div(14 * 0.105).mul(s))),
            on = smoothstep(0.16, 0.18, A1[1])
              .mul(smoothstep(1.42, 1.4, A1[1]))
              .mul(step(0.06, turn))
              .mul(step(turn, 0.94)),
            wind = max(line(turn.sub(0.5), 0.014), line(turn.sub(0.565), 0.0095)).mul(on),
            ringed = max(line(A1[1].sub(0.16), 0.01), max(line(A1[1].sub(1.42), 0.01), over(A1[1].sub(1.5)))),
            k = max(max(wind, ringed), over(float(0.045).sub(aux.x)));
          return { ...alive(COAL, k, P.y.negate()), dark: inFold(0.55) };
        },
        { one: true },
      ),
      { ink: DARK, k: 0.8 },
    );
    // a cream band with a small burst round the wrist of the one, two rings round the other
    const fr = FR[s][1],
      hoop = (t, r, w) =>
        cord(
          (q) => {
            const a = q * TAU;
            return F.A.clone()
              .addScaledVector(fr.d, t * F.l)
              .addScaledVector(fr.n, r * Math.cos(a))
              .addScaledVector(fr.m, r * Math.sin(a) * 0.95);
          },
          w,
          { loop: true, rows: 60 },
        );
    if (s < 0) {
      const g = (p) => {
        const t = reach(F, p);
        return Math.min(t - 0.72, 0.93 - t) * F.l;
      };
      add(
        skinOf(A, { box: armBox(s, -6.0, -3.5), cell: 0.034, off: 0.06, cut: g, lip: 0.055, calm: A, paint: (p) => ({ aux: [g(p), 0, 0, 0] }) }),
        stuff(
          null,
          ({ aux }) => ({
            ...dye(CREAM, ORANGE, max(over(float(0.032).sub(aux.x)), line(aux.x.sub(0.062), 0.005))),
            ink: line(aux.x.sub(0.032), 0.004).mul(0.6),
          }),
          { one: true },
        ),
        { ink: PALE },
      );
      const n = fr.n.clone().multiplyScalar(Math.cos(-1.1)).addScaledVector(fr.m, Math.sin(-1.1)),
        at = onto(A, F.A.clone().addScaledVector(F.d, 0.825).addScaledVector(n, 0.3), 0.075, 6);
      add(burstShape(at, n, 0.085, { up: fr.d.clone().negate(), h: 0.22, thin: 0.1 }), gold(), { ...G, k: 0.4 });
    } else add([hoop(0.86, 0.165, 0.016), hoop(0.81, 0.172, 0.009)], gold(), { ...G, k: 0.45 });
  }
  toon.mode('body');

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
  // ---- stockings: dark up to the middle of the thigh, a double band there, one line down the outside of each leg; above them thin tights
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
      const leg = step(spine(-7), P.x),
        up = step(J.knee[1].y, P.y),
        axis = (k) => {
          const on = (s, b) => P.y.sub(b.A.y).div(b.d.y).mul(b.d[k]).add(b.A[k]),
            at = (s) => mix(on(s, LIMB[s].shin), on(s, LIMB[s].thigh), up);
          return mix(at(-1), at(1), leg);
        },
        sg = leg.mul(2).sub(1),
        turn = atan(P.x.sub(axis('x')).mul(sg), P.z.sub(axis('z')))
          .sub(1.35)
          .mul(0.42),
        topAt = mix(float(-7.42), float(-7.0), leg),
        d = topAt.sub(P.y),
        sock = over(d),
        band = max(over(float(0.034).sub(abs(d.sub(0.034)))), max(line(d.sub(0.12), 0.011), line(d.sub(0.165), 0.006))),
        side = max(line(turn, 0.0125), max(line(turn.sub(0.045), 0.0065), line(turn.sub(0.075), 0.0035))).mul(over(d.sub(0.2))),
        rib = line(fract(atan(P.x.sub(axis('x')), P.z.sub(axis('z'))).mul(36 / TAU)).sub(0.5), 0.1)
          .mul(over(d.sub(0.2)))
          .mul(0.5),
        k = max(band.mul(sock), side),
        thin = dye(['#c99584', '#94635c'], SOOT, 0.42),
        c = dye(COAL, SOOT, rib),
        h = runs(P.y.negate()).mul(k);
      return {
        base: mix(mix(mix(thin.base, c.base, sock), col(ORANGE[0]), k), col(HOT), h.mul(0.85)),
        shade: mix(mix(mix(thin.shade, c.shade, sock), col(ORANGE[1]), k), col('#ffb877'), h.mul(0.85)),
        lit: h.mul(0.55),
        dark: all(P, [
          [-1.0, -8.2, -0.58, -8.36, 0.018, 0.02],
          [-0.42, -8.62, -0.87, -8.74, 0.018, -0.02],
          [0.94, -8.32, 0.5, -8.5, 0.018, -0.02],
          [0.36, -8.75, 0.84, -8.87, 0.018, 0.02],
        ]).mul(step(0.12, P.z)),
      };
    }),
    { ink: DARK },
  );

  // ---- shorts: dark, high in the waist, with a stripe down each side
  const legIn = (p) => (p.x > spine(p.y) ? 1 : -1),
    rim = (p) => {
      const s = legIn(p),
        b = LIMB[s].thigh,
        t = clamp((p.y - b.A.y) / b.d.y),
        a = Math.atan2(s * (p.x - b.A.x - b.d.x * t), p.z - b.A.z - b.d.z * t - 0.05);
      return -6.5 - 0.05 * p.x + 0.34 * bell(a, Math.PI / 2, 0.4) + 0.05 * bell(a, -Math.PI / 2, 0.6);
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
    two = (x, y, z) => Math.max(PANTS(x, y, z), (-6.2 - y) * 0.3 - Math.abs(x - spine(-6))); // two legs, parted by a narrow wedge that begins where hers part: begun higher it left a gap in which her tights showed
  add(
    skinOf(two, {
      box: [
        [-1.95, -7.05, -1.55],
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
          m = smooth(-5.75, -6.6, y) * wideOut(p);
        return 0.03 * m * (crimp(p) - 0.7);
      },
      paint: (p) => {
        const s = legIn(p),
          b = LIMB[s].thigh,
          t = clamp((p.y - b.A.y) / b.d.y);
        return {
          aux: [shorts(p), Math.atan2(s * (p.x - b.A.x - b.d.x * t), p.z - b.A.z - b.d.z * t) * 0.62, p.y - rim(p), 0],
          free: smooth(-6.1, -6.65, p.y) * (1 - crimp(p)),
        };
      },
    }),
    stuff(
      null,
      ({ aux, P }) => {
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
          hem = max(over(float(0.05).sub(aux.x)), max(line(aux.x.sub(0.1), 0.008), line(aux.x.sub(0.135), 0.0045))),
          side = max(line(turn.sub(0.72), 0.014), max(line(turn.sub(0.66), 0.0075), line(turn.sub(0.62), 0.004))).mul(over(aux.x.sub(0.13))),
          x = P.x.add(0.02),
          front = step(0, P.z),
          pocket = line(P.y.add(4.78).add(abs(P.x.add(0.05)).sub(0.75).mul(0.55)), 0.01)
            .mul(step(0.52, abs(P.x.add(0.05))))
            .mul(step(-0.1, P.z))
            .mul(step(abs(P.x.add(0.05)), 1.12)),
          fan = [1, 2, 3]
            .map((i) =>
              line(
                abs(x).sub(
                  P.y
                    .add(4.05)
                    .negate()
                    .mul(0.1 * i)
                    .add(0.075 * i),
                ),
                0.0075 - 0.0015 * i,
              ),
            )
            .reduce((a, b) => max(a, b))
            .mul(front)
            .mul(step(-4.95, P.y))
            .max(
              [1, 2, 3]
                .map((i) => over(float(0.021).sub(length(vec2(abs(x).sub(0.165 * i), P.y.add(4.95))))))
                .reduce((a, b) => max(a, b))
                .mul(front),
            );
        return {
          ...alive(COAL, max(max(hem, side), max(pocket, fan)), P.y.negate()),
          dark: inFold(0.72).mul(hem.oneMinus()).mul(step(0.05, aux.x)),
          ink: max(line(aux.x.sub(0.05), 0.004).mul(0.6), line(x, 0.006).mul(front).mul(step(P.y, -4.3)).mul(step(-6.12, P.y))),
        };
      },
      { one: true },
    ),
    { ink: DARK },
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
  cloth.hang('cuff', (i, v) =>
    LIMB[1].fore.A.clone()
      .addScaledVector(LIMB[1].fore.d, 0.2 + 0.8 * v)
      .add(V(0.3 * Math.sin((i / NETS.cuff.cols) * TAU), 0, 0.3 * Math.cos((i / NETS.cuff.cols) * TAU))),
  ); // no wide sleeve: its net hangs unseen

  // ---- the half skirt: broad pleats that lie over each other from hip to hip round her back; dark ones that end in orange show under and between the cream ones. a: where one hangs (degrees, 0 front, 90 her left), h: half its breadth, l: its length, o: how far out it lies
  const PLEAT = curve([
      [0, 0.8],
      [0.4, 0.93],
      [0.9, 1],
      [0.985, 0.97],
      [1, 0.93],
    ]),
    RIBBON = curve([
      [0, 0.6],
      [0.3, 0.9],
      [0.8, 1.1],
      [1, 1.25],
    ]),
    hung = (a, h, l, o, mat, { ink = DARK, shape = PLEAT, waves = 1.4, notch = 0 } = {}) => {
      const A = (a * Math.PI) / 180,
        W = (h * Math.PI) / 180,
        aOf = (u, v) => A + (u * 2 - 1) * W * shape(v),
        hill = (u) => 0.5 + 0.5 * Math.cos((u * 2 - 1) * waves),
        SF = (u, v) => {
          const x = u * 2 - 1;
          return HP(
            aOf(u, v),
            TOPP - v * (l - notch * (1 - Math.abs(x))),
            0.03 + (o - 0.03) * smooth(-0.12, 0.3, v * l) + 0.1 * (hill(u) - 0.5) * smooth(0.06, 0.5, v) + 0.1 * smooth(0.4, 1, v),
          );
        };
      add(
        panel(SF, {
          rows: 60,
          cols: 28,
          thick: 0.034,
          out: (p) => V(p.x - spine(-5), 0, p.z + 0.08),
          dent: (u, v) => 0.75 * Math.abs(u * 2 - 1) ** 6 * smooth(0.1, 0.4, v),
          net: (u, v, p) => net(aOf(u, v), p.y),
        }),
        mat,
        { net: 'tail', ink },
      );
    };
  const hemmed = (A, B, { from, to = 1.02, inside }) =>
    stuff('tail', ({ aux }) => {
      const c = dye(A, B, smoothstep(from, to, aux.w)),
        d = dye(inside[0], inside[1], smoothstep(0.3, 1, aux.w)),
        inner = step(0.5, aux.z),
        e = aux.y,
        k = max(over(float(0.05).sub(e)), max(line(e.sub(0.13), 0.013), max(line(e.sub(0.18), 0.0075), line(e.sub(0.215), 0.004)))),
        s = line(aux.x.sub(0.045), 0.0045).mul(0.6);
      return {
        base: mix(mix(c.base, d.base, inner), col(ORANGE[0]), max(k, s.mul(inner.oneMinus()))),
        shade: mix(mix(c.shade, d.shade, inner), col(ORANGE[1]), max(k, s.mul(inner.oneMinus()))),
        dark: inFold(0.6),
        ink: line(e.sub(0.05), 0.004).mul(0.6),
      };
    });
  const UNDER = hemmed(COAL, ORANGE, { from: 0.45, to: 1.15, inside: [SOOT, COCOA] }),
    OVER = hemmed(CREAM, AMBER, { from: 0.5, to: 1.12, inside: [COCOA, ORANGE] }),
    LONG = stuff(
      'tail',
      ({ aux }) => {
        const AMBER = ['#ffa95e', '#d2743f'],
          e = min(aux.x, aux.y),
          k = max(over(float(0.026).sub(e)), line(e.sub(0.052), 0.005)),
          c = dye(ORANGE, AMBER, smoothstep(0.25, 1.05, aux.w));
        return { base: mix(c.base, col(CREAM[0]), k), shade: mix(c.shade, col(CREAM[1]), k), ink: line(e.sub(0.026), 0.004).mul(0.4) };
      },
      { sheer: 0.35 },
    );
  for (let i = 0; i < 9; i++) hung(68 + i * 28, 14.6, 1.95 + 0.25 * Math.sin((i / 8) * Math.PI), 0.09, UNDER);
  for (let i = 0; i < 8; i++) hung(82 + i * 28, 12.6, 1.5 + 0.22 * Math.sin((i / 7) * Math.PI), 0.2, OVER, { ink: PALE });
  // the ribbon behind: two long ends and a bow
  hung(170, 6, 4.3, 0.34, LONG, { ink: RUST, shape: RIBBON, waves: 2.4, notch: 0.14 });
  hung(190, 6, 3.75, 0.36, LONG, { ink: RUST, shape: RIBBON, waves: 2.4, notch: 0.14 });

  // ---- the belt with its burst, a thin second one that hangs lower on one side, and the small fellow who hangs from it
  const out = (p) => V(p.x - spine(p.y), 0, p.z + 0.08);
  add(
    panel(
      (u, v) => {
        const a = lerp(-3.3, 3.3, u),
          y = -4.09 - 0.012 * Math.sin(a) - 0.06 * Math.cos(a) - (v - 0.5) * lerp(0.2, 0.27, bell(a, 0, 0.8));
        return HP(a, y, lerp(0.012, 0.05 + 0.02 * smooth(0.5, 1.3, Math.abs(a)), smooth(0, 0.75, v)));
      },
      { rows: 6, cols: 150, thick: 0.045, out, round: true },
    ),
    stuff(null, ({ aux }) => {
      const e = min(aux.y, aux.w.mul(0.25));
      return { ...dye(COCOA, ORANGE, over(float(0.04).sub(e))), ink: line(e.sub(0.04), 0.004) };
    }),
  );
  {
    const c = HP(0.02, -4.2, 0.11),
      n = V(0, 0.12, 1);
    add(burstShape(c, n, 0.21, { h: 0.2, thin: 0.095 }), gold(), { ...G, k: 0.5 });
    const b = HP(Math.PI, -4.2, 0.36),
      N = V(0, 0.1, -1).normalize(); // each loop is a band that opens out from the knot, bulges and is folded in the middle
    for (const s of S)
      add(
        sheet(40, 36, (v, u) => {
          const a = u * TAU,
            C = Math.cos(a),
            Z = Math.sin(a),
            pw = (x, e) => Math.sign(x) * Math.abs(x) ** e,
            w = (0.06 + 0.2 * smooth(0, 0.8, v)) * Math.sqrt(1 - clamp((v - 0.86) / 0.14) ** 2 * 0.75),
            x = 0.04 + v * 0.66,
            lid = v === 0 || v === 1 ? 0 : 1,
            deep1 = 0.028 + 0.085 * Math.sin(Math.PI * Math.min(1, v * 1.06)) ** 0.8;
          const p = b
            .clone()
            .add(V(s * x, 0.05 + 0.2 * v - 0.27 * v * v + pw(Z, 0.8) * w * lid, 0))
            .addScaledVector(N, 0.02 + pw(C, 0.7) * deep1 * lid * (1 - 0.32 * Math.exp(-((Z / 0.22) ** 2)) * (1 - v)) - 0.16 * v * v);
          p.aux = [Z * w, v, w, 0];
          return p;
        }),
        stuff(null, ({ aux }) => {
          const e = aux.z.sub(abs(aux.x)),
            k = max(over(float(0.02).sub(e)), line(e.sub(0.042), 0.0045)),
            pleat = over(
              float(0.026)
                .mul(smoothstep(0.55, 0.05, aux.y))
                .sub(abs(aux.x.sub(aux.y.mul(0.05)))),
            ).mul(step(aux.y, 0.55));
          return { ...dye(ORANGE, CREAM, k), dark: pleat };
        }),
        { ink: RUST },
      );
    add(
      sheet(12, 20, (v, u) => {
        const t = v * Math.PI,
          a = u * TAU;
        return b
          .clone()
          .add(V(0.085 * Math.sin(t) * Math.cos(a), 0.05 + 0.095 * Math.cos(t), 0))
          .addScaledVector(N, 0.06 + 0.06 * Math.sin(t) * Math.sin(a));
      }),
      stuff(null, plain(...ORANGE)),
      { ink: RUST },
    );
  }
  // An orange cord hangs from the belt in one bow, both its ends go in under it; on its lowest place rides the small fellow: a ring round the cord, two links, a loop in his head. Cord, chain and fellow swing with the net of the skirt
  {
    const swings = (g, row) => {
        const p = g.attributes.position,
          n = g.attributes.net.array;
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getX(i) - spine(p.getY(i)), p.getZ(i) + 0.08);
          n[i * 2] = (((row?.a ?? a) / TAU + 1) % 1) * NETS.tail.cols;
          n[i * 2 + 1] = down('tail', row?.y ?? p.getY(i));
        }
        return g;
      },
      there = Object.assign(Object.create(toon), { stuff: (_, f, o) => stuff('tail', f, { sheer: 0.5, ...o }) });
    const way = (t) => {
      const s = Math.sin(t * Math.PI) ** 0.8;
      return HP(lerp(-1.3, 1.24, t), -4.15 - (0.2 + 0.3 * smooth(0, 1, t)) * s, 0.055 + 0.055 * s);
    };
    add(swings(cord(way, 0.022, { rows: 110 })), stuff('tail', plain(...ORANGE), { one: true, sheer: 0.5 }), { net: 'tail', ink: RUST, k: 0.5 });
    const p = way(0.6),
      a = Math.atan2(p.x - spine(p.y), p.z + 0.08),
      n = out(p).normalize(),
      t = V(n.z, 0, -n.x),
      u = 0.029,
      tall = 11 * u,
      link = (y, across, w, h) =>
        cord(
          (q) => {
            const c = Math.cos(q * TAU) * h,
              d = Math.sin(q * TAU) * w;
            return p
              .clone()
              .add(V(0, y + c, 0))
              .addScaledVector(n, 0.02 + (across ? 0 : d))
              .addScaledVector(t, across ? d : 0);
          },
          0.0085,
          { loop: true, rows: 28 },
        );
    add(
      swings(
        merge([
          link(-0.012, false, 0.044, 0.046),
          link(-0.085, true, 0.026, 0.04),
          link(-0.147, false, 0.026, 0.038),
          link(-0.2, true, 0.024, 0.032),
        ]),
        { a },
      ),
      gold('tail'),
      { ...G, net: 'tail', k: 0.35 },
    );
    const foot = p
      .clone()
      .add(V(0, -0.215 - tall, 0))
      .addScaledVector(n, 0.02);
    add(swings(mascotShape(foot, n, V(0, 1, 0), u, { flat: 0.8 }), { a, y: p.y - 0.2 }), mascotPaint(there), { net: 'tail', ink: '#4a1f17', k: 0.6 });
  }

  // ---- boots: one slim piece from under the knee to the toe, dark, with a cream cuff drawn up to a point in front. The foot is cream below an orange line that rises to a point up the instep and higher up the heel; round the ankle lies a fine gold chain with a stone, and at its outer side two small wings.
  // Nothing is put over the ankle: a second shoe on the boot made it thick there and hid the thin place that makes a leg look light. The foot has the parts of a real one: heel bone, sloping instep, ball, long almond toe.
  const SOLE = -12.5,
    TOE = { 1: V(0.4, 0, 0.92).normalize(), '-1': V(-0.2, 0, 0.98).normalize() },
    HIDE = CREAM,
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
          const D = dyed(P).toVar(),
            x = aux.x.sub(s * 1.35).mul(0.24),
            y = aux.y,
            w = smoothstep(-10.05, -10.2, y).mul(step(0.4, aux.z)),
            low = over(D),
            rim = max(line(D.sub(0.012), 0.015), max(line(D.sub(0.058), 0.0065), line(D.sub(0.088), 0.0035))),
            side = max(line(x, 0.0125), max(line(x.add(s * 0.042), 0.0065), line(x.add(s * 0.07), 0.0035)))
              .mul(w)
              .mul(low.oneMinus()),
            k = max(rim, side),
            c = dye(COAL, CREAM, low);
          return { base: mix(c.base, col(ORANGE[0]), k), shade: mix(c.shade, col(ORANGE[1]), k), ink: line(D.add(0.008), 0.004).mul(0.5) };
        },
        { one: true },
      ),
      { ink: DARK, k: 0.8 },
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
          ({ aux }) => {
            const k = max(over(float(0.045).sub(aux.x)), max(line(aux.x.sub(0.1), 0.0085), line(aux.x.sub(0.135), 0.0045)));
            return { ...dye(CREAM, ORANGE, k), ink: line(aux.x.sub(0.045), 0.004).mul(0.6) };
          },
          { one: true, soft: true },
        ),
        { ink: PALE },
      );
    }
    {
      const [a, b] = mid(-9.35),
        c = onto(f, V(a + T.x * 0.5, -9.35, b + T.z * 0.5), 0.07, 8);
      add(burstShape(c, T, 0.12, { h: 0.22, thin: 0.1 }), gold(), { ...G, k: 0.45 });
    }
    // a ring round the ankle, a little lower in front
    {
      const at = (a, y, off) =>
          onto(f, V(A.x + T.x * Math.cos(a) * 0.3 + X.x * Math.sin(a) * 0.3, y, A.z + T.z * Math.cos(a) * 0.3 + X.z * Math.sin(a) * 0.3), off, 8),
        yOf = (a) => -11.16 - 0.1 * Math.cos(a);
      add(
        cord((t) => at(t * TAU, yOf(t * TAU), 0.014), 0.0135, { loop: true, rows: 60 }),
        gold(),
        { ...G, k: 0.45 },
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
      stuff(null, ({ aux }) => dye(COCOA, ORANGE, over(float(0.05).sub(aux.y)))),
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
