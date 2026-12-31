// Lets a strand of hair fall and come to rest, the way a groom is settled before it is drawn: a chain of short links hangs from her head, is pulled down by its weight, slides over the shoulder and stays where the clothes carry it. What comes out is the shape the lock is built round.
import { V, clamp, lerp, smooth } from './build.js';
import { VESPER } from './who.js';
import { slope, upper } from './flesh.js';

const COAT = upper(1),
  bare = (x, y, z) => (Math.hypot(x / 0.74, (y + 0.05) / 0.95, (z + 0.02) / 0.8) - 1) * 0.76;
// the outside of what she wears on her chest, shoulders and arms: the jacket, the turned edge on it, the petals on her left shoulder
export const wear = VESPER
  ? (x, y, z) => COAT(x, y, z) - 0.135 - 0.04 * smooth(-3.5, -2.7, y) /* her blazer and its lapels */
  : (x, y, z) => COAT(x, y, z) - 0.095 - 0.045 * smooth(-2.65, -2.35, y) - (x > 0.4 ? 0.07 * smooth(0.42, 0.62, x) * smooth(-2.95, -2.7, y) : 0);
const away = (f, p) => slope(f, p).normalize();

// root: the last place on her head and the way it leaves it; length: how far down it comes; x: where it should come to lie; land: how far in front of the middle of the shoulder it comes down on it; lift: how far above the clothes. Gives { at(s) -> { p, n, t, on } }: place, outward, along, and how much it lies on her (0..1), s = way from the root
// Hair has weight: from the ear it falls straight down until the shoulder stops it, lies on the top of the shoulder, turns over its edge and goes on down the front as the clothes carry it. Drawn slantwise from the ear to the chest it hung in the air in front of the shoulder.
// It is laid, not thrown: a small change of a measure is always a small change of the lock, and it can be pulled by hand.
export function settle({ root, theta, length, x, land = 0.1, lift = 0.015, bow = 0, turn = 0 }) {
  const side = Math.sign(x),
    n = Math.ceil(length / 0.05),
    step = length / n,
    goal = (s) => lerp(root.x, x + side * bow * Math.sin(s * 1.2 + turn), smooth(0, 1.9, s));
  const first = (f, a, b) => {
      for (let k = 0; k < 12; k++) {
        const m = (a + b) / 2;
        if (f(m)) a = m;
        else b = m;
      }
      return a;
    },
    front = (u, y) => {
      let z = 1.3;
      while (z > land && wear(u, y, z) > lift) z -= 0.05;
      return z <= land ? land : first((q) => wear(u, y, q) > lift, z + 0.05, z);
    };
  let top = -1;
  while (top > -2.6 && wear(x, top, land) > lift) top -= 0.04;
  top = first((y) => wear(x, y, land) > lift, top + 0.04, top);
  const drop = root.y - top;
  let P = Array.from({ length: n + 1 }, (_, i) => {
    const s = i * step,
      u = goal(s);
    return V(u, root.y - s, s < drop ? lerp(root.z, land, smooth(0, drop, s)) : front(u, root.y - s));
  });
  // below the fullest place it hangs, it does not creep back under it
  for (let i = 1; i <= n; i++) if (P[i].y < top - 0.3) P[i].z = Math.max(P[i].z, P[i - 1].z - 0.16 * step);
  // combed: no sharp turn over the shoulder; whatever ends up in the cloth is lifted out of it the shortest way
  for (let k = 0; k < 190; k++) {
    const S = P.map((p, i) =>
      i < 2 || i === n
        ? p.clone()
        : V()
            .addVectors(P[i - 1], P[i + 1])
            .multiplyScalar(0.25)
            .addScaledVector(p, 0.5),
    );
    S.forEach((p, i) => {
      P[i].copy(p);
      if ((k % 4 !== 3 && k < 186) || i < 2 || p.y > -1.2) return;
      const d = wear(p.x, p.y, p.z);
      if (d < lift) {
        const g = away(wear, p);
        g.x *= 0.3;
        p.addScaledVector(g, Math.min(0.05, lift - d));
        P[i].copy(p);
      }
    });
  }
  // even steps along it
  const L = (() => {
    let l = 0;
    const D = [0];
    for (let i = 1; i <= n; i++) D.push((l += P[i].distanceTo(P[i - 1])));
    const E = [];
    for (let i = 0, j = 0; i <= n; i++) {
      const d = (i / n) * l;
      while (j < n - 1 && D[j + 1] < d) j++;
      E.push(V().lerpVectors(P[j], P[j + 1], (d - D[j]) / (D[j + 1] - D[j])));
    }
    P = E;
    length = l;
    return l / n;
  })();
  const T = P.map((_, i) =>
      V()
        .subVectors(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])
        .normalize(),
    ),
    on = P.map((p) => smooth(0.3, 0.02, wear(p.x, p.y, p.z) - lift));
  for (let k = 0; k < 40; k++) {
    let b = on[0];
    for (let i = 1; i < n; i++) {
      const o = on[i];
      on[i] = (b + 2 * o + on[i + 1]) / 4;
      b = o;
    }
  } // it comes to lie on her little by little: at once, its sides jumped out and the outline had corners
  // outward: from the round of the head, slowly to the front, to the surface it lies on
  let N = P.map((p, i) => {
    const a = side * lerp(theta, 0.5, smooth(0.15, 1.6, i * L)),
      m = V(Math.sin(a), 0, Math.cos(a));
    return m.lerp(away(wear, p), on[i]).normalize();
  });
  for (let k = 0; k < 60; k++)
    N = N.map((m, i) =>
      i
        ? V()
            .addVectors(N[i - 1], N[Math.min(n, i + 1)])
            .addScaledVector(m, 1)
            .normalize()
        : m,
    );
  N.forEach((m, i) => m.addScaledVector(T[i], -m.dot(T[i])).normalize());
  return {
    length,
    end: P[n],
    at(s) {
      const u = clamp(s / L, 0, n - 0.0001),
        i = u | 0,
        f = u - i,
        over = Math.max(0, s - length),
        w = (A) => V().lerpVectors(A[i], A[i + 1], f),
        a = P[Math.max(0, i - 1)],
        b = P[i],
        c = P[i + 1],
        d = P[Math.min(n, i + 2)],
        f2 = f * f,
        f3 = f2 * f,
        p = V();
      for (const k of ['x', 'y', 'z'])
        p[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f3);
      const t = w(T).normalize();
      return { p: p.addScaledVector(t, over), n: w(N).normalize(), t, on: lerp(on[i], on[i + 1], f) };
    },
  };
}
// a place beside the middle of a lock, laid on the clothes as well
export function rest(p, lift, on, n) {
  if (on <= 0.01) return p;
  const d = wear(p.x, p.y, p.z);
  return p.addScaledVector(n, clamp(lift - d, -0.03, 0.2) * smooth(0, 0.5, on));
}
