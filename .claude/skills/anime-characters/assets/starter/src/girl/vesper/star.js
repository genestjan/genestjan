// The morning star as a thing: eight rays, each folded along its middle, the upright one the longest. Vesper wears it at her ears, on her tie, on her lapel, and a great one stands behind her head.
import * as THREE from 'three/webgpu';
import { TAU, V, cord, lerp } from '../build.js';

// triangles with an edge between all of them, in the form every other shape has
export function facets(tris) {
  const pos = [],
    nor = [],
    n = tris.length * 3;
  for (const [a, b, c] of tris) {
    const m = V().crossVectors(V().subVectors(b, a), V().subVectors(c, a)).normalize();
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z);
      nor.push(m.x, m.y, m.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('soft', new THREE.Float32BufferAttribute(nor.slice(), 3));
  g.setAttribute('aux', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
  g.setAttribute(
    'more',
    new THREE.Float32BufferAttribute(
      Float32Array.from({ length: n * 2 }, (_, i) => i % 2),
      2,
    ),
  );
  g.setAttribute('net', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}
const LONG = [1.12, 0.52, 0.84, 0.52, 1.12, 0.52, 0.84, 0.52];
// c: its middle, N: which way it looks, r: how large, h: how thick in the middle
export function starShape(c, N, r, { up = V(0, 1, 0), h = 0.2, waist = 0.19 } = {}) {
  const Y = up.clone().addScaledVector(N, -up.dot(N)).normalize(),
    X = V().crossVectors(Y, N),
    at = (a, q, z = 0) =>
      c
        .clone()
        .addScaledVector(X, Math.sin(a) * q * r)
        .addScaledVector(Y, Math.cos(a) * q * r)
        .addScaledVector(N, z * r),
    F = at(0, 0, h),
    B = at(0, 0, -h * 0.6),
    T = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU,
      tip = at(a, LONG[k]);
    for (const s of [-1, 1]) {
      const m = at(a + (s * TAU) / 16, waist);
      T.push(s > 0 ? [F, m, tip] : [F, tip, m], s > 0 ? [B, tip, m] : [B, m, tip]);
    }
  }
  return facets(T);
}
// a long slender blade from A to Z, broadest a little way out, folded along its middle on both sides
export function blade(A, Z, wide, N, belly = 0.22, thick = 0.5) {
  const d = V().subVectors(Z, A),
    S = V().crossVectors(d, N).normalize(),
    M = A.clone().addScaledVector(d, belly),
    l = M.clone().addScaledVector(S, wide),
    r = M.clone().addScaledVector(S, -wide),
    f = M.clone().addScaledVector(N, wide * thick),
    b = M.clone().addScaledVector(N, -wide * thick),
    T = [];
  for (const e of [A, Z])
    for (const [p, q] of [
      [l, f],
      [f, r],
      [r, b],
      [b, l],
    ])
      T.push(e === A ? [e, p, q] : [e, q, p]);
  return facets(T);
}

// Behind her head: a fine double ring, and eight blades of light through it, the one above her crown the longest
export function starHalo({ on, Y, M, seated, ball, golden, stones }) {
  const R = 0.9,
    up = Math.PI,
    ring = (r, w, turn = -1) =>
      golden.push(
        seated(
          cord((t) => on(t * TAU, r), w, { loop: true, rows: 200, cols: 8 }),
          M,
          turn,
        ),
      );
  ring(R, 0.0135);
  ring(R + 0.052, 0.0062);
  for (let k = 0; k < 8; k++) {
    const a = up + (k / 8) * TAU,
      out = k === 0 ? 0.47 : k === 4 ? 0.2 : k % 2 ? 0.21 : 0.36,
      inner = k % 2 ? 0.1 : 0.17;
    golden.push(seated(blade(on(a, R - inner), on(a, R + out), k % 2 ? 0.026 : 0.037, Y, inner / (inner + out)), M, -1));
    if (k % 2 === 0) stones.push(seated(ball(on(a, R, 0.024), 0.026, 0.8), M, -1));
  }
  for (let k = 0; k < 64; k++)
    if (k % 8) {
      const a = up + (k / 64) * TAU,
        far = k % 8 === 4 ? 0.1 : k % 2 ? 0.032 : 0.056;
      golden.push(seated(blade(on(a, R + 0.07), on(a, R + 0.075 + far), 0.0085, Y, 0.3), M, -1));
    }
}
