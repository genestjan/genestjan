// The top of her hair: it is parted on one side, and from the parting slim locks are swept over the head, a layer of its own over sides and back. Their ends are cut straight: with points she looked spiky.
import * as THREE from 'three/webgpu';
import { V, clamp, lerp, sheet, smooth } from '../build.js';

// the parting, as places on a ball: from the front to the back of it
const PART = [V(-0.2, 0.86, 0.48), V(-0.23, 0.97, 0.05), V(-0.12, 0.86, -0.5)].map((v) => v.normalize());
const parting = (t) => {
  const [a, b, c] = PART;
  return a
    .clone()
    .multiplyScalar((1 - t) ** 2)
    .addScaledVector(b, 2 * t * (1 - t) * 1.05)
    .addScaledVector(c, t * t)
    .normalize();
};
// Locks lie side by side round the sides and the back of the head, equally broad, and end on one line that falls gently from her brow to the back. Of unequal length and breadth they looked tangled
// from: where on the parting (0 in front, 1 behind); to: the angle it ends at (0 front, + her left); end: how low; wide: half its width; bow: how much it swings on the way; up: which lies over which; red: how far the red climbs
const EACH = 8,
  STEP = 180 / EACH;
export const CROWN = [1, -1].flatMap((s) =>
  Array.from({ length: EACH }, (_, i) => {
    const k = i / (EACH - 1),
      a = STEP * (i + 0.5);
    return {
      from: 0.04 + 0.92 * k,
      to: s * a,
      end: lerp(0.36, -0.06, smooth(15, 120, a)),
      wide: 0.2,
      red: 0,
      bow: s * lerp(s > 0 ? 0.12 : 0.05, 0, k),
      up: i % 2 ? 1 : 2,
    };
  }).slice(3),
); /* none in front and round the horns: there her fringe runs clean from the parting */
const LIFT = 0.1,
  THICK = 0.045,
  VAULT = 0.05,
  DEPTH = 0.08;

// lay: hair.js, the place on the head; way: how far down a height is; Q: the way down to the widest place. what: the skin of the locks is made calm there too
export function crownLocks({ lay, way, Q, rad, soften }) {
  const put = (e, off) => {
    const s = (Math.acos(clamp(e.y, -1, 1)) / (Math.PI / 2)) * Q;
    return lay(Math.atan2(e.x, e.z) / rad, s, off);
  };
  return CROWN.map((o, n) => {
    const A = parting(o.from),
      t1 = (way(o.end) / Q) * (Math.PI / 2),
      a = o.to * rad,
      B = V(Math.sin(t1) * Math.sin(a), Math.cos(t1), Math.sin(t1) * Math.cos(a)),
      w = Math.acos(clamp(A.dot(B), -1, 1)),
      side0 = V().crossVectors(A, B).normalize();
    const mid = (t) =>
        A.clone()
          .multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w))
          .addScaledVector(B, Math.sin(t * w) / Math.sin(w))
          .addScaledVector(side0, o.bow * Math.sin(Math.PI * clamp(t)) * (1 - 0.35 * t))
          .normalize(),
      seed = (n * 0.618 + 0.13) % 1,
      cols = 20,
      rows = 44;
    // cut straight across, with one small step
    const cut = (x) => -0.03 * smooth(-0.05, 0.05, (n % 2 ? x : -x) - 0.25);
    return soften(
      sheet(rows, cols * 2, (v, u) => {
        const face = u <= 0.5,
          x = face ? u * 4 - 1 : 3 - u * 4,
          end = 1 + cut(x) / Math.max(0.6, w),
          t = lerp(0, end, v),
          k = smooth(0.35, 1, v),
          m = mid(t),
          T = mid(t + 0.01)
            .sub(mid(t - 0.01))
            .normalize(),
          S = V().crossVectors(m, T).normalize(),
          wide = o.wide * lerp(0.5, 1, smooth(0, 0.45, t)) * lerp(1, 0.97, k),
          e = m.addScaledVector(S, x * wide).normalize();
        const open = smooth(0, 0.25, v),
          vault = VAULT * (1 - Math.abs(x) ** 2.4) * lerp(0.35, 1, smooth(0, 0.3, t)) * lerp(1, 0.75, k),
          off =
            lerp(
              0.045,
              LIFT + (o.up - 1) * 0.034 + 0.05 * smooth(50, 100, Math.abs(o.to)) /* the locks beside and behind lie further out */,
              smooth(0, 0.5, t),
            ) +
            0.02 * smooth(0.75, 1, t) +
            (v === 1 ? 0 : face ? vault : -THICK * open - 0.004);
        const p = put(e, off);
        p.aux = [x, v, seed, 0];
        p.net = [0, 0];
        p.free = 0.05 + 0.9 * DEPTH + 2 * Math.round(o.red * 20);
        p.ink = smooth(0.0, 0.2, v) * lerp(0.55, 1, smooth(0.3, 0.6, v));
        return p;
      }),
    );
  });
}
