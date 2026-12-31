// Claude's mascot as a real thing: a terracotta block with two upright dark eyes, a stub on each side and four short legs in two pairs. He sits in her hair as a clip, and he dances on top of her head. (Once a ring of light was his stage: it was in the way.)
// Measures in squares of his own grid, from his feet up. Every block has softly rounded edges.
import * as THREE from 'three/webgpu';
import { attribute, cos, float, mix, sin, step, vec3 } from 'three/tsl';
import { TAU, V, clamp, cord, lerp, merge, sheet, smooth } from '../build.js';

export const CLAY = ['#d97757', '#ad5140'],
  DARK = ['#241613', '#1a0f0e'];
// what of him moves by itself: 1 body, 2 and 3 arms, 4 to 7 legs, 8 eyes; 0 the ring, 9 what floats round it
const PARTS = [
  [1, [0, 6.55, 0], [5, 4.45, 2.7]],
  [2, [-5.75, 6.4, 0], [1.05, 1.05, 1.25]],
  [3, [5.75, 6.4, 0], [1.05, 1.05, 1.25]],
  ...[-3.9, -1.8, 1.8, 3.9].map((x, i) => [4 + i, [x, 1.5, 0], [0.55, 1.5, 1.1]]),
  [8, [-2.55, 7.6, 2.7], [0.62, 1.4, 0.18]],
  [8, [2.55, 7.6, 2.7], [0.62, 1.4, 0.18]],
];
const block = (put, turn, c, h, r, seat, dark) => {
  r = Math.min(r, ...h);
  const pos = [],
    nor = [],
    idx = [],
    arc = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.tan((1 - t) * (Math.PI / 4)) * r);
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1,
      sg = f % 2 ? 1 : -1,
      b = (ax + 1) % 3,
      d = (ax + 2) % 3,
      line = (k) => [...arc.map((a) => -h[k] + r - a), ...arc.map((a) => h[k] - r + a).reverse()],
      B = line(b),
      D = line(d),
      base = pos.length / 3;
    for (const v of D)
      for (const u of B) {
        const q = [0, 0, 0];
        q[ax] = sg * h[ax];
        q[b] = u;
        q[d] = v;
        const inner = q.map((x, k) => clamp(x, -h[k] + r, h[k] - r)),
          n = V(...q.map((x, k) => x - inner[k])).normalize(),
          p = put(
            V(...inner)
              .addScaledVector(n, r)
              .add(V(...c)),
          ),
          N = turn(n);
        pos.push(p.x, p.y, p.z);
        nor.push(N.x, N.y, N.z);
      }
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 9; i++) {
        const o = base + j * 10 + i,
          t = [o, o + 1, o + 10, o + 10, o + 1, o + 11];
        idx.push(...(sg > 0 ? t : [t[0], t[2], t[1], t[3], t[5], t[4]]));
      }
  }
  const n = pos.length / 3,
    g = new THREE.BufferGeometry(),
    all = (v) =>
      new THREE.Float32BufferAttribute(
        Array.from({ length: n * v.length }, (_, i) => v[i % v.length]),
        v.length,
      );
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('soft', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aux', all([dark, 0, 0, 0]));
  g.setAttribute('more', all([0, dark ? 0 : 1]));
  g.setAttribute('net', all([0, 0]));
  if (seat) g.setAttribute('seat', all(seat));
  g.setIndex(idx);
  return g;
};
// c: the place between his feet; N the way he looks, Y up; u: one square; flat: how deep he is beside his own depth; seated: with what the dance needs
export function mascotShape(c, N, Y, u, { flat = 1, seated = false } = {}) {
  N = N.clone().normalize();
  Y = Y.clone().addScaledVector(N, -Y.dot(N)).normalize();
  const X = V().crossVectors(Y, N),
    turn = (n) =>
      V()
        .addScaledVector(X, n.x)
        .addScaledVector(Y, n.y)
        .addScaledVector(N, n.z / flat)
        .normalize(),
    put = (p) =>
      c
        .clone()
        .addScaledVector(X, p.x * u)
        .addScaledVector(Y, p.y * u)
        .addScaledVector(N, p.z * u * flat);
  return merge(
    PARTS.map(([k, at, h]) => {
      const p = put(V(...at));
      return block(put, turn, at, h, k === 8 ? 0.12 : 0.42, seated ? [p.x, p.y, p.z, k] : null, k === 8 ? 1 : 0);
    }),
  );
}
export const mascotPaint = (toon) =>
  toon.stuff(null, ({ aux }) => {
    const c = toon.plain,
      k = step(0.5, aux.x),
      a = c(...CLAY)(),
      b = c(...DARK)();
    return { base: mix(a.base, b.base, k), shade: mix(a.shade, b.shade, k) };
  });

// Claude's burst: rays of unequal length round a middle, a little domed
export const RAYS = Array.from({ length: 12 }, (_, i) => ({
  a: (i / 12) * TAU + [0.05, -0.06, 0.03, 0.07, -0.04, 0.02][i % 6],
  l: [1, 0.86, 0.95, 0.82, 1.02, 0.88, 0.97][i % 7],
}));
export const burstEdge = (a, thin = 0.085) =>
  Math.max(
    ...RAYS.map((r) => {
      const d = Math.atan2(Math.sin(a - r.a), Math.cos(a - r.a));
      return Math.abs(d) > 1 ? 0.1 : Math.min(r.l / Math.cos(d), (thin * (1 - 0.0 * r.l)) / Math.max(1e-4, Math.abs(Math.sin(d))));
    }),
    0.2,
  );
export function burstShape(c, N, r, { up = V(0, 1, 0), h = 0.16, thin = 0.085, seat = null } = {}) {
  N = N.clone().normalize();
  const Y = up.clone().addScaledVector(N, -up.dot(N)).normalize(),
    X = V().crossVectors(Y, N),
    M = 12 * 24,
    E = Array.from({ length: M }, (_, i) => burstEdge((i / M) * TAU, thin));
  const g = sheet(6, M, (v, u) => {
    const i = Math.round(u * M) % M,
      a = (i / M) * TAU,
      q = E[i] * r * (v <= 0.5 ? v * 2 : v < 0.8 ? 1 : (1 - v) * 5),
      z = v <= 0.5 ? h * r * (1 - 0.45 * v * 2 * E[i]) : v < 0.8 ? 0.2 * h * r : 0;
    const p = c
      .clone()
      .addScaledVector(X, Math.sin(a) * q)
      .addScaledVector(Y, Math.cos(a) * q)
      .addScaledVector(N, z);
    p.ink = 0.7;
    return p;
  });
  if (seat) {
    const n = g.attributes.position.count;
    g.setAttribute(
      'seat',
      new THREE.Float32BufferAttribute(
        Array.from({ length: n * 4 }, (_, i) => seat[i % 4]),
        4,
      ),
    );
  }
  return g;
}

// ---- he on top of her head
export const STAGE = { at: V(0, 1.12, -0.05), up: V(0, 1, 0), face: 0.55, r: 0.6, u: 0.062 };
export const mascotHalo = (toon, add) =>
  add(mascotShape(STAGE.at, V(0, 0, 1), V(0, 1, 0), STAGE.u, { seated: true }), mascotPaint(toon), { ink: '#4a1f17', k: 0.8 });
// Where a point of the halo is just now. J: { a: how high he hops, how he leans, how he is squashed, which way he looks; arms, legs: how far up each; eyes: how far open }
export const danced = (p, U, J, noteOf) => {
  const seat = attribute('seat', 'vec4'),
    M = vec3(...STAGE.at.toArray()),
    Y = vec3(...STAGE.up.toArray()),
    u = STAGE.u,
    k = seat.w.floor().toVar(),
    is = (n) => step(k.sub(n).abs(), 0.5),
    him = step(0.5, k).mul(step(k, 8.5));
  // the ring turns, its little suns turn with it and jump with the notes
  const about = (v, a) =>
      v
        .mul(cos(a))
        .add(Y.cross(v).mul(sin(a)))
        .add(Y.mul(Y.dot(v)).mul(cos(a).oneMinus())),
    note = noteOf(seat.w.fract().mul(2.5).fract()),
    lone = step(8.5, k),
    q = p
      .sub(seat.xyz)
      .mul(note.mul(0.7).add(1))
      .add(seat.xyz)
      .add(Y.mul(note.mul(0.12).add(sin(U.time.mul(1.3).add(seat.w.mul(40))).mul(0.012)))),
    ring = about(mix(p, q, lone).sub(M), U.halo.x);
  // he: every part by itself first, then all of him over his feet
  const o = p.sub(M).toVar(),
    up = J.arms.x
      .mul(is(2))
      .add(J.arms.y.mul(is(3)))
      .mul(2.6 * u)
      .add(
        J.legs.x
          .mul(is(4).add(is(6)))
          .add(J.legs.y.mul(is(5).add(is(7))))
          .mul(1.5 * u),
      ),
    eye = seat.y.sub(STAGE.at.y),
    y0 = mix(o.y, eye.add(o.y.sub(eye).mul(J.eyes)), is(8)).add(up),
    x1 = o.x.mul(J.a.z.add(1)),
    z1 = o.z.mul(J.a.z.mul(0.5).add(1)),
    y1 = y0.mul(J.a.z.oneMinus()),
    c = cos(J.a.y),
    s = sin(J.a.y),
    x2 = x1.mul(c).sub(y1.mul(s)),
    y2 = y1.mul(c).add(x1.mul(s)).add(J.a.x.mul(u)).add(float(0.02)),
    C = cos(J.a.w),
    S = sin(J.a.w),
    cp = cos(J.look),
    sp = sin(J.look),
    h = y2.sub(4.4 * u),
    y3 = h
      .mul(cp)
      .add(z1.mul(sp))
      .add(4.4 * u)
      .add(sp.mul(1.2 * u)) /* leaning back he looks up at one */,
    z3 = z1.mul(cp).sub(h.mul(sp)),
    fellow = vec3(x2.mul(C).add(z3.mul(S)), y3, z3.mul(C).sub(x2.mul(S)));
  const whole = mix(ring, fellow, him),
    r1 = whole,
    a = U.halo.y,
    b = U.halo.z,
    r2 = vec3(r1.x.mul(cos(a)).sub(r1.y.mul(sin(a))), r1.y.mul(cos(a)).add(r1.x.mul(sin(a))), r1.z),
    r3 = vec3(r2.x, r2.y.mul(cos(b)).sub(r2.z.mul(sin(b))), r2.z.mul(cos(b)).add(r2.y.mul(sin(b))));
  return r3
    .mul(U.worn)
    .add(M)
    .add(vec3(0, U.halo.w.mul(0.2), 0));
};

// The steps: he is on the ground exactly at a stroke of the drum and in the air until the next, throws his arms up with the snare, crouches and shivers in a roll and leaps where it ends. Without a song he sways, looks about and waves now and then
export function createSteps(J) {
  const S = { t: 0, n: -1, steps: 0, leap: -9, ran: false, lean: 0, arms: [0, 0], turn: 0, look: 0, spin: 0, spun: 0 };
  return (song, dt, toward, above = 0) => {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    S.t += dt;
    const k = song?.dance ?? 0,
      on = k > 0.2,
      hop = on ? song.hop : null,
      full = on ? clamp((song.full - 0.3) / 0.6) : 0,
      big = on ? lerp(0.5, 1, full) : 0.3,
      run = on ? song.trills.find((t) => t && t.ms > t.r[0] - 30 && t.ms < t.end) : null;
    if (hop && hop.n !== S.n) {
      S.n = hop.n;
      S.steps++;
      if (S.steps % 12 === 0) S.spin += TAU;
    }
    if (S.ran && !run) {
      S.leap = S.t;
      S.spin += TAU;
    }
    S.ran = !!run;
    const idle = (S.t / 1.1) % 1,
      u = hop ? clamp(hop.u) : idle,
      side = (hop ? S.steps : Math.floor(S.t / 1.1)) % 2 ? 1 : -1,
      lt = (S.t - S.leap) / 0.75,
      leap = lt < 1 ? 4 * lt * (1 - lt) * 6.5 : 0,
      air = run ? 0 : on ? 4 * u * (1 - u) * 3.1 * big * Math.min(1, (hop?.gap ?? 0.65) / 0.45) : 4 * u * (1 - u) * 0.5,
      up = Math.max(air, leap),
      press = (hop ? Math.exp(-hop.land / 0.07) * 0.12 * big : 0) + (run ? 0.12 : 0),
      clap = song?.snare ?? 0,
      kind = Math.floor(S.steps / 6) % 3,
      seen = smooth(0.3, 0.7, above) /* one looks down on him: he is glad and shows it */,
      wave = !on && (seen > 0.5 || S.t % 9 < 1.6) ? 0.55 + 0.45 * Math.sin(S.t * 13) : 0;
    const e = (r) => 1 - Math.exp(-dt * r),
      goal = run
        ? [0.2, 0.2]
        : seen > 0.5 && on
          ? [side < 0 ? 1 : 0.45, side > 0 ? 1 : 0.45]
          : lt < 1.1
            ? [1, 1]
            : !on
              ? [0, wave]
              : kind === 0
                ? [side < 0 ? 0.9 : 0, side > 0 ? 0.9 : 0]
                : kind === 1
                  ? [0.7 + clap * 0.3, 0.7 + clap * 0.3]
                  : [clap, clap];
    for (const i of [0, 1]) S.arms[i] += (goal[i] - S.arms[i]) * e(24);
    S.lean += ((on ? side * 0.15 * big : Math.sin(S.t * 1.5) * 0.07) - S.lean) * e(14);
    S.spun += (S.spin - S.spun) * e(8);
    {
      let d = toward - S.turn;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      S.turn += d * e(5);
      S.look += (clamp(above, -0.12, 1.2) * 0.86 - S.look) * e(6);
      J.look.value = S.look;
    }
    const legs = up > 0.35 ? Math.min(1, up / 1.2) : 0,
      shut = run || S.t % 3.7 < 0.13;
    J.a.value.set(
      up + (run ? Math.abs(Math.sin(S.t * 60)) * 0.35 : 0),
      S.lean,
      press,
      S.turn + S.spun + (on ? 0.2 * side * big : 0.25 * Math.sin(S.t * 0.6)),
    );
    J.arms.value.set(...S.arms);
    J.legs.value.set(side > 0 ? legs : 0, side > 0 ? 0 : legs);
    J.eyes.value = shut ? 0.16 : lt < 1.2 ? 1.2 : 1;
  };
}
