// Her horns: two dark spirals that rise out of her hair over the temples, swing out and back, come round under themselves and end in a red point that looks up again. Every measure stands here.
import { TAU, V, cord, lerp, merge, sheet, smooth } from '../build.js';
import { starShape } from './star.js';

// base: where it leaves her head; up: the way it sets out; out: the side it swings to; r: half of the first turn; round: how far it goes round (in half turns); close: how fast the turn grows smaller; thick: at the root; drift: how far the point is carried off, outward and to the front, so the curl opens like a corkscrew and never comes back into her hair; rings: how many ridges
export const HORN = {
  base: V(0.5, 0.84, 0.3),
  up: V(0.36, 0.93, 0.04),
  out: V(0.9, -0.06, -0.42),
  r: 0.55,
  round: 2.02,
  close: 0.15,
  thick: 0.232,
  drift: V(0.46, 0.1, 0.36),
  rings: 18,
};
const plane = (s) => {
  const U = HORN.up.clone().normalize(),
    H = HORN.out.clone().addScaledVector(U, -HORN.out.dot(U)).normalize(),
    N = V().crossVectors(U, H);
  if (N.z < 0) N.negate();
  for (const v of [U, H, N]) v.x *= s;
  return { U, H, N, B: V(HORN.base.x * s, HORN.base.y, HORN.base.z) };
};
const START = -0.55; // so far it begins inside her head
export function wayOfHorn(s) {
  const { U, H, N, B } = plane(s),
    C = B.clone().addScaledVector(H, HORN.r),
    P = (v) => {
      const a = lerp(START, HORN.round * Math.PI, v),
        r = HORN.r * Math.exp(-HORN.close * Math.max(0, a));
      return a < 0
        ? B.clone().addScaledVector(U, a * HORN.r)
        : C.clone()
            .addScaledVector(H, -Math.cos(a) * r)
            .addScaledVector(U, Math.sin(a) * r)
            .add(V(HORN.drift.x * s, HORN.drift.y, HORN.drift.z).multiplyScalar(smooth(0.2, 1, v)));
    };
  return {
    at: P,
    frame(v) {
      const p = P(v),
        T = P(Math.min(1, v + 0.004))
          .sub(P(Math.max(0, v - 0.004)))
          .normalize(),
        n = N.clone().addScaledVector(T, -N.dot(T)).normalize(),
        o = V().crossVectors(T, n).normalize();
      if (o.dot(V().subVectors(p, C)) < 0) o.negate();
      return { p, T, n, o };
    },
  };
}
const thickAt = (v) =>
  HORN.thick *
    lerp(0.45, 1, smooth(0.03, 0.15, v)) /* slim where it is still in her hair, or its corners look out in front */ *
    Math.max(0, 1 - v ** 1.55) ** 0.82 +
  0.0015;
// the ridges stand close at the root, further apart and lower toward the point
const ringAt = (v) => HORN.rings * (1 - (1 - v) ** 1.25);
export function hornShapes() {
  const horns = [],
    golden = [],
    stars = [];
  for (const s of [1, -1]) {
    const W = wayOfHorn(s),
      rows = 210,
      F = Array.from({ length: rows + 1 }, (_, i) => W.frame(i / rows));
    horns.push(
      sheet(rows, 20, (v, u) => {
        const { p, n, o } = F[Math.round(v * rows)],
          a = u * TAU,
          ph = ringAt(v),
          saw = ph - Math.floor(ph),
          k = smooth(0.92, 0.5, v),
          ridge = 1 + k * (0.13 * (saw < 0.8 ? saw / 0.8 : (1 - saw) / 0.2) - 0.05),
          c = Math.cos(a),
          q = Math.sin(a),
          keel = 1 + 0.2 * Math.max(0, c) ** 5,
          r = thickAt(v) * ridge;
        const x = p
          .clone()
          .addScaledVector(o, c * r * keel)
          .addScaledVector(n, q * r * 0.86);
        x.aux = [c, v, saw, k];
        x.ink = lerp(0.95, 0.5, v);
        return x;
      }),
    );
    // a gold band where it leaves her hair, with a fine second one, and a small red star on the front of it
    for (const [v, w, h] of [
      [0.155, 0.045, 0.022],
      [0.205, 0.015, 0.015],
    ]) {
      const R = thickAt(v) * 1.1,
        half = w;
      golden.push(
        sheet(8, 40, (y, u) => {
          const { p, T, n, o } = W.frame(v),
            a = u * TAU,
            b = y * TAU,
            c = Math.cos(a),
            q = Math.sin(a),
            k = R + h * Math.cos(b);
          return p
            .clone()
            .addScaledVector(T, half * Math.sin(b))
            .addScaledVector(o, c * k * (1 + 0.2 * Math.max(0, c) ** 5))
            .addScaledVector(n, q * k * 0.86);
        }),
      );
    }
    {
      const { p, T, n } = W.frame(0.155);
      stars.push(starShape(p.clone().addScaledVector(n, thickAt(0.155) * 0.86 * 1.1 + 0.02), n, 0.095, { up: T, h: 0.3 }));
    }
  }
  return { horns: merge(horns), golden: merge(golden), stars: merge(stars) };
}
