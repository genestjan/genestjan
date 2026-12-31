// Her measures, turned by hand (../shape.js is the panel). Nothing is built anew: all of the space round her is bent, and everything in it goes along - skin, clothes, hair, jewels, their ink lines and their shades.
// Two things that did not touch before cannot touch after it, as long as the space is never folded: so every push fades out over a way longer than the push itself, and the hair needs to know nothing of it (cloth.js reckons in the space that is not bent).
// Every measure has one place it belongs to; the same place lights up when one points at its dial.
import { EARWAY } from './head.js';
import * as THREE from 'three/webgpu';
import { Fn, If, abs, dot, float, length, max, mix, normalize, positionGeometry, sign, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { uniform, uniformArray } from './values.js';
import { smooth } from './build.js';
import { J } from './flesh.js';
import { VESPER } from './who.js';

// key, name, smallest, largest, group. 0 is as she was made. Lengths in her units (a head is 1.96), sizes as a part of themselves
export const DIALS = [
  ['head', 'Head size', -0.14, 0.14, 'Head'],
  ['face', 'Face width', -0.12, 0.12, 'Head'],
  ['chin', 'Chin length', -0.09, 0.09, 'Head'],
  ['ear', 'Ear length', -0.45, 0.45, 'Head'],
  ['neckLong', 'Neck length', -0.16, 0.22, 'Head'],
  ['neck', 'Neck width', -0.22, 0.28, 'Head'],
  ['shoulder', 'Shoulder width', -0.18, 0.22, 'Upper body'],
  ['rib', 'Rib cage', -0.14, 0.16, 'Upper body'],
  ['bust', 'Bust', -0.3, 0.32, 'Upper body'],
  ['waist', 'Waist', -0.17, 0.24, 'Upper body'],
  ['belly', 'Belly depth', -0.1, 0.16, 'Upper body'],
  ['torso', 'Torso length', -0.45, 0.5, 'Upper body'],
  ['hip', 'Hip width', -0.18, 0.26, 'Hips and legs'],
  ['seat', 'Hip depth', -0.18, 0.2, 'Hips and legs'],
  ['thigh', 'Thighs', -0.24, 0.26, 'Hips and legs'],
  ['knee', 'Knees', -0.2, 0.24, 'Hips and legs'],
  ['calf', 'Calves', -0.24, 0.28, 'Hips and legs'],
  ['ankle', 'Ankles', -0.22, 0.32, 'Hips and legs'],
  ['leg', 'Leg length', -1, 1.1, 'Hips and legs'],
  ['foot', 'Foot size', -0.2, 0.22, 'Hips and legs'],
  ['armLong', 'Arm length', -0.12, 0.12, 'Arms'],
  ['upperArm', 'Upper arms', -0.24, 0.34, 'Arms'],
  ['foreArm', 'Forearms', -0.24, 0.34, 'Arms'],
  ['hand', 'Hand size', -0.18, 0.2, 'Arms'],
];
const AT = Object.fromEntries(DIALS.map(([k], i) => [k, i])),
  NECK = [0, -1.1, -0.1],
  EAR = {
    root: [0.546, -0.33, -0.1],
    way: new THREE.Vector3(...EARWAY).normalize(),
    hinge: [0.36, 0.18],
    from: 0.26,
    to: 0.62,
    more: 1.2,
  }; /* what of an ear lies in and under her hair stands still: moved with the rest it came out on the other side of a lock. hinge: where it bends, just outside the hair; from, to: how far out it begins to move and moves whole */
const c3 = (v) => vec3(v.x, v.y, v.z);

// how she was made differs from the shape she is built from (flesh.js): Vesper has a short neck, a high waist, long legs with slim calves and firm shoulders. The dials turn on from here, 0 is this
const BASE = VESPER
    ? { head: -0.085, chin: -0.02, neckLong: -0.36, torso: -0.34, leg: 0.7, shoulder: 0.075, calf: -0.17, knee: -0.05, thigh: -0.05, hand: -0.04 }
    : {},
  OWN = DIALS.map(([k]) => BASE[k] ?? 0);
export function createFigure() {
  const now = uniformArray([...OWN], 'float'),
    lit = uniformArray(
      DIALS.map(() => 0),
      'float',
    ),
    pulse = uniform(0),
    goal = DIALS.map(() => 0),
    U = { hook: uniform(new THREE.Vector3()), on: uniform(0), ear: uniform(new THREE.Vector2()) };
  // where her arms are now (arm.js moves the right one): shoulder, elbow, wrist
  const bones = {
    1: [J.shoulder[1], J.elbow[1], J.wrist[1]].map((v) => uniform(v.clone())),
    '-1': [J.shoulder[-1], J.elbow[-1], J.wrist[-1]].map((v) => uniform(v.clone())),
  };
  const a = (k) => now.element(AT[k]),
    f = (k) => lit.element(AT[k]),
    hill = (y, lo, a1, b1, hi) => smoothstep(lo, a1, y).mul(smoothstep(hi, b1, y));

  // The places. y: how high; every one is 1 in its middle and runs out softly. kind: 'arm' what is built on an arm, 'body', or null for hair and all else
  const legAt = (p) => {
    const s = step(0, p.x),
      t = smoothstep(-5.4, -8.5, p.y),
      u = smoothstep(-8.5, -11.4, p.y),
      x = mix(mix(float(-0.57), float(-0.53), t), mix(float(0.51), float(0.46), t), s).add(mix(float(0.03), float(0.14), s).mul(u)),
      z = mix(mix(float(-0.1), float(0.02), t), mix(float(-0.08), float(0.16), t), s)
        .add(t.mul(t.oneMinus()).mul(0.48))
        .add(u.mul(-0.2))
        .sub(u.mul(u.oneMinus()).mul(0.5));
    return vec2(x, z);
  };
  const regions = (p) => {
    const y = p.y,
      ax = abs(p.x);
    const head = smoothstep(-1.46, -0.98, y),
      front = smoothstep(-0.55, 0.05, p.z),
      face = smoothstep(0.4, -0.15, y).mul(smoothstep(-1.42, -1.0, y)),
      chin = hill(y, -1.5, -0.98, -0.94, -0.5)
        .mul(smoothstep(-0.15, 0.45, p.z))
        .mul(smoothstep(0.75, 0.3, ax));
    const neck = hill(y, -1.62, -1.38, -1.18, -0.95).mul(smoothstep(0.85, 0.36, length(vec2(p.x, p.z.add(0.12)))));
    const inner = mix(float(0.22), float(0.92), smoothstep(-2.0, -3.0, y)).add(smoothstep(-3.9, -4.8, y).mul(0.14)),
      shoulder = smoothstep(inner, inner.add(0.5), ax)
        .mul(smoothstep(-1.28, -1.75, y))
        .mul(smoothstep(-7.6, -6.7, y));
    const rib = hill(y, -4.0, -3.1, -2.2, -1.5),
      waist = hill(y, -4.95, -4.15, -3.9, -3.05),
      hip = hill(y, -6.9, -5.6, -5.0, -4.15),
      out = (w) =>
        smoothstep(0, w, ax).mul(
          smoothstep(w * 2.3, w * 1.15, ax)
            .mul(0.7)
            .add(0.3),
        );
    const b = p.sub(vec3(sign(p.x).mul(0.4), -2.8, 0.26)).div(vec3(0.95, 0.95, 1.0)),
      bust = smoothstep(1, 0.2, length(b));
    const L = legAt(p),
      d = p.xz.sub(L).toVar(),
      far = length(d),
      near = smoothstep(1.05, 0.42, far),
      limb = (lo, a1, b1, hi) => hill(y, lo, a1, b1, hi).mul(near);
    return {
      head,
      front,
      face,
      chin,
      neck,
      shoulder,
      rib,
      waist,
      hip,
      out,
      bust,
      d,
      thigh: limb(-8.5, -7.7, -6.6, -5.7),
      knee: limb(-9.1, -8.62, -8.4, -7.8),
      calf: limb(-10.9, -9.9, -9.5, -8.75),
      ankle: limb(-11.9, -11.5, -11.2, -10.3),
      foot: smoothstep(-11.0, -11.6, y).mul(smoothstep(1.5, 0.8, far)),
      L,
    };
  };
  // along an arm. p: where the point is now; q: where it was built, if it was built on an arm
  const arm = (p, kind) => {
    const own = kind === 'arm',
      q = own ? positionGeometry : p,
      s = step(0, q.x),
      pick = (i) => mix(bones[-1][i], bones[1][i], s).toVar(),
      rest = (n) => mix(c3(J[n][-1]), c3(J[n][1]), s),
      S = pick(0),
      E = pick(1),
      W = pick(2),
      [A, B, C] = own ? ['shoulder', 'elbow', 'wrist'].map(rest) : [S, E, W],
      u = B.sub(A),
      v = C.sub(B),
      tU = dot(q.sub(A), u).div(dot(u, u)).clamp(0, 1).toVar(),
      tV = dot(q.sub(B), v).div(dot(v, v)).toVar(),
      tF = tV.clamp(0, 1).toVar(),
      low = smoothstep(-0.14, 0.14, dot(q.sub(B), normalize(normalize(u).add(normalize(v))))).toVar();
    const axis = mix(S.add(E.sub(S).mul(tU)), E.add(W.sub(E).mul(tF)), low).toVar(),
      r = p.sub(axis).toVar(),
      here = own
        ? float(1)
        : smoothstep(0.85, 0.42, length(r))
            .mul(smoothstep(0.78, 1.12, abs(p.x)))
            .mul(smoothstep(-7.4, -6.6, p.y));
    return {
      S,
      E,
      W,
      tU,
      tF,
      low,
      r,
      here: here.toVar(),
      upper: smoothstep(0.1, 0.4, tU).mul(low.oneMinus()).mul(here),
      fore: low.mul(smoothstep(1.06, 0.86, tV)).mul(here),
      hand: smoothstep(0.97, 1.08, tV).mul(here),
    };
  };

  // bends the space. p: where a point is, with every movement in it
  // while every measure is as she was made there is nothing to reckon (on)
  const bend = (p0, kind) =>
    Fn(() => {
      const p = p0.toVar(),
        all = p.toVar();
      If(U.on.greaterThan(0), () => {
        const o = p.toVar(),
          m = kind !== 'head' && arm(p, kind);
        if (m) {
          o.addAssign(m.r.mul(m.upper.mul(a('upperArm')).add(m.fore.mul(a('foreArm')))));
          o.addAssign(p.sub(m.W).mul(m.hand).mul(a('hand')));
          o.addAssign(m.E.sub(m.S).mul(m.tU).add(m.W.sub(m.E).mul(m.tF)).mul(a('armLong')).mul(m.here));
        }
        const w = regions(p),
          sx = sign(p.x),
          d = vec3(0).toVar();
        if (kind !== 'head') {
          const own = (
            kind === 'arm' ? smoothstep(0.5, 0.1, m.tU).mul(m.low.oneMinus()) : float(1)
          ).toVar(); /* the skin at the shoulder goes along with the chest, further down an arm does not */
          d.x.addAssign(sx.mul(w.shoulder).mul(a('shoulder')));
          d.addAssign(
            vec3(sx.mul(w.out(0.85)).mul(0.9), 0, p.z.add(0.08))
              .mul(w.rib)
              .mul(a('rib'))
              .mul(own),
          );
          if (kind !== 'arm') {
            d.addAssign(
              p
                .sub(vec3(sx.mul(0.34), -2.72, 0.02))
                .mul(w.bust)
                .mul(a('bust'))
                .mul(vec3(0.75, 0.75, 1.15))
                .mul(smoothstep(-0.25, 0.2, p.z)),
            );
            d.addAssign(
              vec3(sx.mul(w.out(0.62)), 0, p.z.add(0.05).mul(0.7))
                .mul(w.waist)
                .mul(a('waist')),
            );
            d.z.addAssign(
              hill(p.y, -5.4, -4.7, -4.2, -3.4)
                .mul(smoothstep(-0.2, 0.3, p.z))
                .mul(smoothstep(1.3, 0.3, abs(p.x)))
                .mul(a('belly')),
            );
          }
          d.x.addAssign(
            sx
              .mul(w.out(1.0))
              .mul(w.hip)
              .mul(a('hip'))
              .mul(kind === 'arm' ? 0.55 : 1),
          );
          d.z.subAssign(w.hip.mul(smoothstep(0.1, -0.5, p.z)).mul(a('seat')));
          const grow = w.thigh
              .mul(a('thigh'))
              .add(w.knee.mul(a('knee')))
              .add(w.calf.mul(a('calf')))
              .add(w.ankle.mul(a('ankle'))),
            inward = step(0, w.d.x.mul(sx).negate()),
            side = mix(float(1), smoothstep(0, 0.3, abs(p.x)), inward);
          d.addAssign(vec3(w.d.x.mul(side), 0, w.d.y).mul(grow));
          d.addAssign(
            p
              .sub(vec3(w.L.x, -12.5, w.L.y.add(0.12)))
              .mul(vec3(side, 1, 1))
              .mul(w.foot)
              .mul(a('foot')),
          );
          // longer or shorter: her head stays where it is, everything below goes down, and the floor with it (drop)
          d.y.subAssign(
            smoothstep(-1.02, VESPER ? -1.85 : -1.6, p.y)
              .mul(a('neckLong'))
              .add(smoothstep(-2.0, -5.0, p.y).mul(a('torso')))
              .add(p.y.add(5.9).div(-5.4).clamp(0, 1).mul(a('leg'))),
          );
          d.addAssign(vec3(p.x, 0, p.z.add(0.12)).mul(w.neck).mul(a('neck')));
        }
        d.x.addAssign(p.x.mul(w.face).mul(w.front).mul(a('face')));
        d.y.subAssign(w.chin.mul(a('chin')));
        d.addAssign(
          p
            .sub(vec3(...NECK))
            .mul(w.head)
            .mul(a('head')),
        );
        all.assign(o.add(d));
      });
      return all;
    })();
  // an ear is longer along itself; what hangs in it goes along (hook)
  // up: how far it is lifted at its root and, more, at its point (radians): she moves her ears (ears.js)
  const ear = (p0) => {
    const s0 = sign(p0.x),
      r0 = p0.sub(vec3(s0.mul(EAR.root[0]), EAR.root[1], EAR.root[2])).toVar(),
      out = r0.x.mul(s0),
      free = smoothstep(EAR.from, EAR.to, out),
      w = free
        .mul(U.ear.x.add(U.ear.y.mul(smoothstep(0.35, 1.0, out))))
        .mul(EAR.more)
        .toVar(),
      o = out.sub(EAR.hinge[0]).toVar(),
      h = r0.y.sub(EAR.hinge[1]).toVar(),
      p = vec3(
        s0.mul(
          o
            .mul(w.cos())
            .sub(h.mul(w.sin()))
            .add(EAR.hinge[0] + EAR.root[0]),
        ),
        h
          .mul(w.cos())
          .add(o.mul(w.sin()))
          .add(EAR.hinge[1] + EAR.root[1]),
        r0.z.sub(o.max(0).mul(w).mul(0.12)).add(EAR.root[2]),
      ).toVar();
    const s = sign(p.x),
      way = vec3(s.mul(EAR.way.x), EAR.way.y, EAR.way.z),
      root = vec3(s.mul(EAR.root[0]), EAR.root[1], EAR.root[2]);
    return p.add(way.mul(max(dot(p.sub(root), way), 0)).mul(a('ear')));
  };

  // how much a point belongs to the place whose dial one points at
  const mark = (p0, kind) =>
    Fn(() => {
      const p = p0.toVar(),
        all = float(0).toVar();
      If(pulse.greaterThan(0), () => {
        const w = regions(p),
          m = arm(p, kind);
        let s = w.head
          .mul(f('head'))
          .add(w.face.mul(w.front).mul(f('face')))
          .add(w.chin.mul(f('chin')))
          .add(
            smoothstep(-1.0, -1.15, p.y)
              .mul(smoothstep(-1.62, -1.5, p.y))
              .mul(smoothstep(0.6, 0.4, abs(p.x)))
              .mul(max(f('neckLong'), f('neck'))),
          );
        const trunk = kind === 'arm' ? 0 : 1;
        s = s
          .add(
            smoothstep(0.42, 0.85, abs(p.x))
              .mul(hill(p.y, -2.5, -2.15, -1.7, -1.4))
              .mul(f('shoulder')),
          )
          .add(hill(p.y, -3.9, -3.4, -2.0, -1.6).mul(trunk).mul(f('rib')))
          .add(w.bust.smoothstep(0.15, 0.5).mul(trunk).mul(f('bust')))
          .add(hill(p.y, -4.5, -4.2, -3.8, -3.5).mul(trunk).mul(f('waist')))
          .add(
            hill(p.y, -5.2, -4.7, -4.3, -3.9)
              .mul(smoothstep(0, 0.25, p.z))
              .mul(trunk)
              .mul(f('belly')),
          )
          .add(hill(p.y, -5.2, -4.8, -2.0, -1.6).mul(trunk).mul(f('torso')))
          .add(
            hill(p.y, -6.1, -5.6, -4.9, -4.5)
              .mul(trunk)
              .mul(max(f('hip'), smoothstep(0.1, -0.2, p.z).mul(f('seat')))),
          );
        if (trunk)
          s = s
            .add(hill(p.y, -8.2, -7.9, -6.2, -5.8).mul(f('thigh')))
            .add(hill(p.y, -9.0, -8.75, -8.25, -8.0).mul(f('knee')))
            .add(hill(p.y, -10.7, -10.4, -9.2, -8.9).mul(f('calf')))
            .add(hill(p.y, -11.75, -11.6, -11.1, -10.8).mul(f('ankle')))
            .add(smoothstep(-5.7, -6.1, p.y).mul(f('leg')))
            .add(smoothstep(-11.45, -11.65, p.y).mul(f('foot')));
        if (kind !== 'body')
          s = s.add(
            m.here.mul(
              max(
                m.upper.max(m.low.oneMinus().mul(smoothstep(0.05, 0.2, m.tU))).mul(max(f('upperArm'), f('armLong'))),
                m.low.mul(max(m.fore.mul(f('foreArm')), f('armLong'))).max(m.hand.mul(f('hand'))),
              ),
            ),
          );
        all.assign(s.clamp(0, 1));
      });
      return all;
    })();

  // the same for a single point of her head, for what is reckoned outside the card: her eye the camera goes to, her mouth, the halo
  const crown = (p) => {
    const g = goal.map((v, i) => v + OWN[i]),
      w = smooth(-1.46, -0.98, p.y),
      fc = smooth(0.4, -0.15, p.y) * smooth(-1.42, -1, p.y) * smooth(-0.55, 0.05, p.z),
      x = p.x,
      y = p.y,
      z = p.z;
    p.x += x * fc * g[AT.face] + (x - NECK[0]) * w * g[AT.head];
    p.y += (y - NECK[1]) * w * g[AT.head];
    p.z += (z - NECK[2]) * w * g[AT.head];
    return p;
  };
  const uncrown = (p) => {
    const k = 1 + goal[AT.head] + OWN[AT.head];
    p.x = (p.x - NECK[0]) / k + NECK[0];
    p.y = (p.y - NECK[1]) / k + NECK[1];
    p.z = (p.z - NECK[2]) / k + NECK[2];
    return p;
  };
  const hookAt = (hook, long) => {
    const e = goal[AT.ear];
    const p = new THREE.Vector3(hook.x, hook.y, hook.z),
      out = p.x - EAR.root[0],
      w = smooth(EAR.from, EAR.to, out) * EAR.more * (U.ear.value.x + U.ear.value.y * smooth(0.35, 1, out)),
      o = out - EAR.hinge[0],
      y = p.y - EAR.root[1] - EAR.hinge[1];
    p.set(
      EAR.root[0] + EAR.hinge[0] + o * Math.cos(w) - y * Math.sin(w),
      EAR.root[1] + EAR.hinge[1] + y * Math.cos(w) + o * Math.sin(w),
      p.z - Math.max(0, o) * w * 0.12,
    ).addScaledVector(EAR.way, long * e);
    const q = crown(p.clone());
    U.hook.value.copy(q).sub(hook);
  };
  let flash = 0,
    lift = 0;
  const names = Object.keys(AT);
  return {
    U,
    bend,
    ear,
    mark,
    pulse,
    bones,
    crown,
    uncrown,
    hookAt,
    names,
    get: (k) => goal[AT[k]],
    set(k, v) {
      goal[AT[k]] = v;
    },
    get drop() {
      return lift;
    },
    // points at a measure: its place lights up once
    show(k) {
      lit.array.forEach((_, i) => {
        lit.array[i] = i === AT[k] ? 1 : 0;
      });
      flash = 1e-6;
    },
    update(dt, time, still) {
      let moved = false;
      DIALS.forEach((_, i) => {
        const w = goal[i] + OWN[i],
          v = now.array[i];
        if (v !== w) {
          now.array[i] = still || Math.abs(w - v) < 1e-4 ? w : v + (w - v) * (1 - Math.exp(-14 * dt));
          moved = true;
        }
      });
      U.on.value = now.array.some((v) => v !== 0) ? 1 : 0;
      lift = now.array[AT.neckLong] + now.array[AT.torso] + now.array[AT.leg];
      if (flash > 0) {
        flash += dt / 0.85;
        if (flash >= 1) flash = 0;
      }
      pulse.value = flash > 0 ? Math.sin(Math.PI * Math.min(1, flash) ** 0.55) : 0;
      return moved;
    },
  };
}
