// The four-leaved clover, her sign: in her hair, at her collar, on her chest, belt, hands and leg. One shape for all of them, so a change here changes every one.
import { TAU, V, cord, lerp, merge, sheet, smooth } from '../build.js';

// c: the middle; n: the way out of what it is pinned to; size: the length of a leaf; up: where its top points; line: how strong its ink is; stem: with a stalk; loose: how far the leaves may move (little where something lies right behind them, or they sink into it)
// The leaves hinge at the middle (toon.js, clover); which way and how far is kept with every point in net and free.
export function cloverShape(c, n, { size = 0.178, up = V(0.16, 1, 0), line = 1, stem = true, fine = 1, height = 1, loose = 1 } = {}) {
  const N = n.clone().normalize(),
    Y = up.clone().addScaledVector(N, -N.dot(up)).normalize(),
    X = V().crossVectors(Y, N),
    k0 = size / 0.178,
    at = (x, y, z) => c.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(N, z);
  // one leaf: a heart with its point in the middle of the clover, domed, its two halves a little folded along the vein
  const heart = (k) => {
    const a = (k + 0.5) * (Math.PI / 2) + 0.06,
      D = Y.clone().multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)),
      S = V().crossVectors(D, N),
      len = size * [1, 0.93, 1.03, 0.95][k];
    return sheet(Math.round(16 * fine), Math.round(48 * fine), (v, u) => {
      const t = u * TAU,
        top = v < 0.62,
        r = top ? v / 0.62 : (1 - v) / 0.38,
        hx = Math.sin(t) ** 3,
        dip = Math.min(t, TAU - t),
        hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 17) / 29 + 0.13 * Math.exp(-((dip / 0.5) ** 2)); // a shallow notch: a deep one made two petals of every leaf
      const x = hx * r * 0.55 * smooth(-0.1, 0.55, hy),
        y = 0.06 + lerp(0.55, hy, r) * 0.94,
        p = c
          .clone()
          .addScaledVector(D, y * len)
          .addScaledVector(S, x * len)
          .addScaledVector(N, len * height * (0.16 * y * y + 0.1 * Math.abs(x) + (top ? 0.085 : -0.02) * Math.sqrt(Math.max(0, 1 - r * r))));
      p.aux = [hx * r, y, k, r];
      p.ink = line;
      p.net = [N.x * size * loose, N.y * size * loose];
      p.free = N.z * size * loose;
      return p;
    });
  };
  const bead = sheet(8, 16, (v, u) => {
    const t = v * Math.PI,
      a = u * TAU,
      r = 0.021 * k0;
    return at(r * Math.sin(t) * Math.cos(a), r * Math.sin(t) * Math.sin(a), 0.014 * k0 + r * 0.8 * Math.cos(t));
  });
  const stalk =
    stem &&
    cord(
      (t) => at((0.07 * t * t + 0.02 * Math.sin(t * 3)) * k0, (-0.02 - 0.2 * t) * k0, (-0.012 - 0.02 * t) * k0),
      (v) => (0.0125 - 0.004 * v) * k0,
      { rows: 20, taper: 10 },
    );
  return { leaves: merge([0, 1, 2, 3].map(heart)), bead, stalk };
}
