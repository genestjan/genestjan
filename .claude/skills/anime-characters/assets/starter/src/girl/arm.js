// Moves her arms and hands. Everything on them is built once, hanging loosely; here it is bent at the shoulder, the elbow, the wrist and every joint of the fingers, in the vertex shader. Each joint turns what lies beyond it round one axis, and close to the joint only a part of the way, so skin and cloth bend in a bow and never collapse.
// The right arm can go anywhere: say where the wrist should be, which way the fingers and the palm look, and reach() finds shoulder and elbow. Her left has the bell sleeve, which is cloth of its own, so there only the hand moves.
import * as THREE from 'three/webgpu';
import { attribute, cos, cross, dot, float, int, positionGeometry, sin, smoothstep, step, vec3 } from 'three/tsl';
import { uniform, uniformArray } from './values.js';
import { V, clamp, lerp, smooth } from './build.js';
import { J, LIMB } from './flesh.js';
import { HAND } from './hand.js';

const vec = (v) => vec3(v.x, v.y, v.z),
  Q = () => new THREE.Quaternion();
const rig = (s) => ({
  shoulder: uniform(new THREE.Vector4(1, 0, 0, 0)),
  elbow: uniform(new THREE.Vector4(1, 0, 0, 0)),
  lift: uniform(new THREE.Vector3()) /* the shoulder itself goes up and forward with a raised arm */,
  twist: uniform(0),
  wrist: uniform(new THREE.Vector4(1, 0, 0, 0)),
  bend: uniformArray(
    Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)),
    'vec4',
  ),
  joints: uniformArray(
    HAND[s].fingers.flatMap((f) => f.joints.map((j) => new THREE.Vector4(j.x, j.y, j.z, 0))),
    'vec4',
  ),
  axes: uniformArray(
    HAND[s].fingers.map((f) => new THREE.Vector4(f.axis.x, f.axis.y, f.axis.z, 0)),
    'vec4',
  ),
});
export const RIG = { 1: rig(1), '-1': rig(-1) };
const turn = (v, axis, angle) => {
  const c = cos(angle),
    s = sin(angle);
  return v
    .mul(c)
    .add(cross(axis, v).mul(s))
    .add(axis.mul(dot(axis, v)).mul(c.oneMinus()));
};

// to the side of the thumb is the other way round on the other hand; with one sign for both, the V of her right hand had its two fingers crossed
const SIDE = (H) => Math.sign(V().crossVectors(H.IN, H.D).dot(H.Z));

// kind: 'shoulder' the skin of the upper arm and what lies on it, 'arm' what lies on the right arm further down, 'hand' her right hand with its fingers, 'left' her left hand. The weights always come from where a point was built. way: true for a direction instead of a place
export function posed(kind, p, way = false) {
  const s = kind === 'left' ? 1 : -1,
    R = RIG[s],
    H = HAND[s],
    P = positionGeometry,
    about = (q, pivot, axis, angle) => (way ? turn(q, axis, angle) : turn(q.sub(pivot), axis, angle).add(pivot));
  let q = p;
  if (kind === 'hand' || kind === 'left') {
    const net = attribute('net', 'vec2'),
      on = step(-0.5, net.x),
      k = int(net.x.max(0).add(0.5)),
      u = net.y,
      b = R.bend.element(k),
      axis = R.axes.element(k).xyz,
      at = (j) => R.joints.element(k.mul(3).add(j)).xyz;
    q = about(q, at(2), axis, b.z.mul(smoothstep(1.72, 2.28, u)).mul(on));
    q = about(q, at(1), axis, b.y.mul(smoothstep(0.76, 1.24, u)).mul(on));
    q = about(q, at(0), axis, b.x.mul(smoothstep(-0.3, 0.3, u)).mul(on));
    q = about(
      q,
      at(0),
      vec(H.IN),
      b.w
        .mul(SIDE(H))
        .mul(smoothstep(-0.3, 0.3, u))
        .mul(on),
    );
  }
  const W = vec(H.W);
  q = about(q, W, R.wrist.xyz, R.wrist.w.mul(smoothstep(-0.16, 0.12, dot(P.sub(W), vec(H.D)))));
  if (kind === 'left') return q;
  const S = vec(J.shoulder[s]),
    E = vec(J.elbow[s]),
    U = LIMB[s].upper,
    F = LIMB[s].fore,
    u = U.d.clone().normalize(),
    f = F.d.clone().normalize(),
    mid = u.clone().add(f).normalize();
  if (!way) {
    const h = vec(V().crossVectors(u, f).normalize()),
      back = vec(V().crossVectors(mid, V().crossVectors(u, f)).normalize()),
      o = P.sub(E),
      l = dot(o, vec(mid)),
      on = smoothstep(0.5, 1.9, R.elbow.w).mul(smoothstep(0.42, 0.03, l.abs())),
      outer = smoothstep(-0.05, 0.16, dot(o, back)); // bent, an elbow is a narrow blunt point and not the end of a sausage
    q = q.sub(h.mul(dot(o, h)).mul(on.mul(outer.mul(0.3).add(0.14)))).add(back.mul(on.mul(on).mul(outer).mul(0.06)));
  }
  q = about(q, W, vec(f), R.twist.mul(smoothstep(0.12, 0.98, dot(P.sub(E), vec(f)).div(F.l))));
  q = about(q, E, R.elbow.xyz, R.elbow.w.mul(smoothstep(-0.17, 0.17, dot(P.sub(E), vec(mid)))));
  const w = kind === 'shoulder' ? attribute('aux', 'vec4').w /* held() in body.js */ : smoothstep(-0.05, 0.62, dot(P.sub(S), vec(u)));
  q = about(q, S, R.shoulder.xyz, R.shoulder.w.mul(w));
  return way ? q : q.add(R.lift.mul(smoothstep(0, 0.6, w)));
}

// ---- how the fingers lie: for index, middle, ring, little, thumb: [root, middle joint, last joint, to the side of the thumb], added to how they were built
export const SHAPES = {
  rest: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  peace: [
    [-0.12, -0.3, -0.16, 0.17],
    [-0.1, -0.36, -0.18, -0.17],
    [1.2, 1.15, 0.5, 0],
    [1.15, 1.05, 0.5, 0.05],
    [0.35, 0.55, 0.75, 0],
  ],
  soft: [
    [0.3, 0.42, 0.2, 0],
    [0.42, 0.5, 0.22, 0],
    [0.5, 0.55, 0.25, 0],
    [0.55, 0.55, 0.25, 0],
    [0.12, 0.1, 0.1, 0],
  ], // a loose fist, held before the mouth
  fist: [
    [0.85, 1.15, 0.5, 0],
    [0.95, 1.2, 0.5, 0],
    [1.02, 1.15, 0.5, 0],
    [1.05, 1.1, 0.5, 0.04],
    [0.08, 0.12, 0.3, 0],
  ],
  paw: [
    [0.62, 0.95, 0.42, 0.04],
    [0.66, 0.98, 0.42, 0],
    [0.7, 0.98, 0.42, 0],
    [0.74, 0.95, 0.42, -0.04],
    [0.1, 0.2, 0.25, 0],
  ], // a cat's paw: loosely curled, seen from the front
  flat: [
    [-0.02, -0.16, -0.08, 0.02],
    [0, -0.18, -0.1, 0],
    [0.03, -0.18, -0.1, 0],
    [0.06, -0.16, -0.08, 0],
    [0.05, 0, 0, 0],
  ],
  open: [
    [-0.2, -0.22, -0.12, 0.14],
    [-0.2, -0.26, -0.14, 0.03],
    [-0.17, -0.24, -0.14, -0.08],
    [-0.12, -0.2, -0.1, -0.2],
    [-0.2, -0.05, 0, 0],
  ],
};

export function createArms() {
  const S = J.shoulder[-1],
    E = J.elbow[-1],
    W = J.wrist[-1],
    H = HAND[-1],
    u = V().subVectors(E, S),
    f = V().subVectors(W, E),
    lu = u.length(),
    lf = f.length(),
    hinge = V().crossVectors(u, f).normalize(),
    rest = u.angleTo(f),
    basis = (a, b) => {
      const x = a.clone().normalize(),
        z = V().crossVectors(x, b).normalize(),
        y = V().crossVectors(z, x);
      return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    };
  const out = (q, target) => {
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      const l = Math.hypot(q.x, q.y, q.z),
        a = 2 * Math.atan2(l, q.w);
      if (l < 1e-6) target.set(1, 0, 0, 0);
      else target.set(q.x / l, q.y / l, q.z / l, a);
    },
    own = basis(H.D, H.IN),
    pole0 = E.clone().sub(S);
  const now = { fingers: { 1: SHAPES.rest.map((r) => [...r]), '-1': SHAPES.rest.map((r) => [...r]) } };
  // to: where the wrist is, pole: which way the elbow points, D and IN: where fingers and palm look; c: how far the elbow, h: how far the hand obeys (0: they hang; over 1: a little too far, as in a swing)
  const joints = { S: S.clone(), E: E.clone(), W: W.clone(), q: Q() };
  function reach(to, pole, D, IN, c, h) {
    const p = pole0.clone().lerp(pole, clamp(c)),
      up = V(-0.015, 0.11, 0.09).multiplyScalar(clamp(c, 0, 1.2) * smooth(-4.4, -2.4, to.y)),
      w = V().subVectors(to, S).sub(up),
      d = clamp(w.length(), 0.7, (lu + lf) * 0.998);
    w.setLength(d);
    const bend = Math.PI - Math.acos(clamp((lu * lu + lf * lf - d * d) / (2 * lu * lf), -1, 1)),
      el = Q().setFromAxisAngle(hinge, bend - rest),
      wb = f.clone().applyQuaternion(el).add(u),
      sh = basis(w, p).multiply(basis(wb, u).invert());
    const arm = sh.clone().multiply(el),
      hand = arm.clone();
    if (h > 1e-4) hand.slerp(basis(D, IN).multiply(own.clone().invert()), h).normalize();
    const local = arm.clone().invert().multiply(hand);
    // what the hand turns more than the arm: its roll goes into the forearm, bone over bone, the rest bends the wrist
    const fu = f.clone().normalize(),
      k = local.x * fu.x + local.y * fu.y + local.z * fu.z,
      tw = Q()
        .set(fu.x * k, fu.y * k, fu.z * k, local.w)
        .normalize(),
      wr = tw.clone().invert().multiply(local);
    let a = 2 * Math.atan2(k, local.w);
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const R = RIG[-1];
    out(sh, R.shoulder.value);
    out(el, R.elbow.value);
    out(wr, R.wrist.value);
    R.twist.value = a;
    R.lift.value.copy(up);
    joints.S.copy(S).add(up);
    joints.E.copy(u).applyQuaternion(sh).add(S).add(up);
    joints.W.copy(w).add(S).add(up);
    joints.q.copy(hand);
  }
  // her raised arm as three round bones, for the hair that has to go under it (cloth.js, solid): forearm, palm, fingers as they are bent now
  function bones() {
    const { E, W, q } = joints,
      d = H.D.clone().applyQuaternion(q),
      i = H.IN.clone().applyQuaternion(q),
      b = now.fingers[-1],
      curl = clamp((b[0][0] + b[1][0] + b[2][0] + 0.6 * (b[1][1] + b[2][1])) / 5),
      K = W.clone().addScaledVector(d, 0.42);
    return [
      { a: E.clone(), b: W.clone(), ra: 0.22, rb: 0.15 },
      { a: W.clone(), b: K, ra: 0.13, rb: 0.14 },
      {
        a: K.clone(),
        b: K.clone()
          .addScaledVector(d, 0.5 * (1 - 0.95 * curl))
          .addScaledVector(i, 0.12 + 0.16 * curl),
        ra: 0.13,
        rb: 0.08,
      },
    ];
  }
  // each joint of a finger runs after where it should be, the outer ones a little later
  function fingers(s, want, dt, quick = 13) {
    const have = now.fingers[s];
    RIG[s].bend.array.forEach((v, i) => {
      for (let j = 0; j < 4; j++)
        have[i][j] = dt ? lerp(have[i][j], want[i][j], 1 - Math.exp(-quick * (1 - 0.14 * (j % 3) - 0.05 * i) * dt)) : want[i][j];
      v.set(...have[i]);
    });
  }
  return { joints, reach, bones, fingers, now, home: { W: W.clone(), D: H.D.clone(), IN: H.IN.clone() } };
}
