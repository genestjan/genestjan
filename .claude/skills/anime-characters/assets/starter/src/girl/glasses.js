// Glasses: two round rims of thin wire, bridge, temples that run under the hair, and thin glass.
import * as THREE from 'three/webgpu';
import { V, TAU, merge, sheet, smooth } from './build.js';
import { CLAUDE } from './who.js';
import { faceZ } from './head.js';

// Clover's are round and of one thin wire. Claude's are soft squares whose outer corners rise like the eyes of a cat: a broad brow of dark lacquer above, gold wire below, and a small burst where the temples begin
const X = CLAUDE ? 0.362 : 0.352,
  Y = CLAUDE ? -0.352 : -0.368,
  A = CLAUDE ? 0.268 : 0.248,
  H = CLAUDE ? 0.202 : 0.234,
  N = CLAUDE ? 0.62 : 1,
  lift = (o, u) => (CLAUDE ? 0.062 * smooth(0.25, 1, o) * smooth(-0.1, 0.9, u) : 0),
  bent = (x) => -0.42 * x * x - 0.1 * Math.abs(x) ** 3;
// they sit as near to the eyes as the lashes let them, so that the tip of the nose stands out in front of them
const NEAR = (() => {
    let m = -9;
    for (let i = 0; i < 24; i++)
      for (let k = 0; k <= 4; k++) {
        const a = (i / 24) * TAU,
          x = X + A * (k / 4) * Math.cos(a),
          y = Y + H * (k / 4) * Math.sin(a);
        m = Math.max(m, faceZ(x, y) - bent(x));
      }
    return m + 0.02;
  })(),
  depth = (x) => NEAR + bent(x);
const rimAt = (s, a, k = 1) => {
  const c = Math.cos(a),
    i = Math.sin(a),
    x = s * X + s * A * k * Math.sign(c) * Math.abs(c) ** N,
    o = Math.sign(c) * Math.abs(c) ** N,
    u = Math.sign(i) * Math.abs(i) ** N,
    y = Y + H * k * u + k * lift(o, u);
  return V(x, y, depth(x));
};
// round: which way is outward at t, for the light that runs along the wire; along: how far down a straight piece
function wire(at, rows, r, loop, round = () => [0, 1]) {
  const O = Array.from({ length: rows + 1 }, (_, i) => at(i / rows));
  return sheet(rows, 12, (v, u) => {
    const i = Math.round(v * rows),
      T = V()
        .subVectors(O[loop ? (i + 1) % rows : Math.min(rows, i + 1)], O[loop ? (i - 1 + rows) % rows : Math.max(0, i - 1)])
        .normalize(),
      Z = V(0, 0.12, 1).normalize();
    if (Math.abs(T.z) > 0.8) Z.set(1, 0, 0);
    Z.addScaledVector(T, -Z.dot(T)).normalize();
    const S = V().crossVectors(T, Z),
      a = u * TAU,
      k = r(v),
      p = O[i]
        .clone()
        .addScaledVector(Z, Math.cos(a) * k * 1.1)
        .addScaledVector(S, Math.sin(a) * k);
    p.aux = [...round(v), loop ? 0 : 1, v];
    return p;
  });
}
export function frameGeometry() {
  const out = [];
  for (const s of [1, -1]) {
    out.push(
      wire(
        (t) => rimAt(s, t * TAU),
        120,
        (v) => (CLAUDE ? 0.0092 + 0.0125 * smooth(-0.15, 0.35, Math.sin(v * TAU)) * (0.65 + 0.35 * smooth(-0.6, 0.9, Math.cos(v * TAU))) : 0.0122),
        true,
        (t) => [s * Math.cos(t * TAU), Math.sin(t * TAU)],
      ),
    );
    const e = V(s * (X + A - 0.002), Y + (CLAUDE ? 0.12 : 0.04), depth(X + A) - 0.005),
      c = new THREE.CatmullRomCurve3(
        [e, V(s * 0.665, Y + 0.08, 0.58), V(s * 0.71, Y + 0.12, 0.35), V(s * 0.722, Y + 0.15, 0.1), V(s * 0.7, Y + 0.15, -0.05)],
        false,
        'centripetal',
      );
    out.push(
      wire(
        (t) => c.getPoint(t),
        50,
        () => 0.012,
        false,
      ),
    );
  }
  const b = new THREE.CatmullRomCurve3([
    V(-X + A - 0.008, Y + 0.06, depth(0.07)),
    V(0, Y + 0.095, depth(0) + 0.02),
    V(X - A + 0.008, Y + 0.06, depth(0.07)),
  ]);
  out.push(
    wire(
      (t) => b.getPoint(t),
      20,
      () => 0.0118,
      false,
    ),
  );
  return merge(out);
}
export const lensGeometry = () =>
  merge(
    [1, -1].map((s) =>
      sheet(
        12,
        72,
        (v, u) => {
          const p = rimAt(s, u * TAU, v * 0.99);
          p.z = depth(p.x) - 0.004 + 0.012 * (1 - v * v);
          p.aux = [Math.cos(u * TAU) * v * s, Math.sin(u * TAU) * v, s, 0];
          return p;
        },
        { closed: false },
      ),
    ),
  );
// where Claude's small bursts sit, and where they look
export const charms = () => [1, -1].map((s) => [V(s * (X + A + 0.004), Y + 0.135, depth(X + A) + 0.02), V(s * 0.35, 0, 0.94).normalize()]);
