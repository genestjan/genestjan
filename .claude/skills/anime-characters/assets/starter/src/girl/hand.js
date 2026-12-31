// Her hands: their measures, their shape and where they bend. body.js makes the surfaces out of this, arm.js moves them.
// What makes a hand look right (from drawing guides, and from what went wrong here before): the wrist runs into the hand without any step, the palm only grows broad toward the knuckles; the middle finger is about as long as the palm; the knuckles lie on a bow, the little finger's furthest back; a relaxed hand bends each next finger a little more; the thumb grows out of a soft ball beside the wrist, lies along the hand and ends beside the first piece of the index finger. A palm as broad at the wrist as at the knuckles is a lump on the arm; a thumb that starts at the knuckles is a stub.
import { V, clamp, lerp, smooth } from './build.js';
import { J, LIMB } from './flesh.js';

const hyp = Math.hypot,
  blend = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
const bone = (a, b, r0, r1) => ({ a, b, r0, r1, w: V().subVectors(b, a), l: a.distanceToSquared(b) }),
  far = (B, x, y, z) => {
    const { a, w } = B,
      X = x - a.x,
      Y = y - a.y,
      Q = z - a.z,
      t = clamp((X * w.x + Y * w.y + Q * w.z) / B.l);
    return hyp(X - w.x * t, Y - w.y * t, Q - w.z * t) - lerp(B.r0, B.r1, t);
  };
// index, middle, ring, little: [how far to the side of the thumb, how far from the wrist, how long, how thick at the root]
const ROW = [
    [0.099, 0.405, 0.475, 0.0405],
    [0.034, 0.425, 0.53, 0.0415],
    [-0.032, 0.41, 0.49, 0.0395],
    [-0.093, 0.37, 0.385, 0.0355],
  ],
  PIECES = [0.44, 0.74]; // where along a finger its two inner joints are
export const SIZE = 1;

function make(s) {
  const W = J.wrist[s].clone(),
    F = LIMB[s].fore.d.clone().normalize();
  // hanging loosely: in the line of the forearm, a little more upright, the palm to her thigh and a little back
  const D = F.clone()
      .add(V(0.03 * s, -0.42, 0.06))
      .normalize(),
    IN = V(-0.8 * s, 0, -0.6);
  IN.addScaledVector(D, -IN.dot(D)).normalize();
  const Z = V().crossVectors(D, IN);
  if (Z.z < 0) Z.negate();
  const pt = (d, z, i) =>
      W.clone()
        .addScaledVector(D, d * SIZE)
        .addScaledVector(Z, z * SIZE)
        .addScaledVector(IN, i * SIZE),
    fingers = [],
    palm = [bone(W.clone().addScaledVector(F, -0.24), W.clone(), 0.09, 0.08)];
  for (const [k, [z, d, l, r]] of ROW.entries()) {
    const knuckle = pt(d, z, -0.012 - 0.02 * (1 - ((z - 0.01) / 0.12) ** 2)),
      G = D.clone()
        .addScaledVector(Z, z * 0.42 - 0.012)
        .normalize(),
      turn = 0.16 + 0.05 * k,
      pip = 0.34 + 0.07 * k,
      dip = 0.2 + 0.03 * k,
      n = 12,
      P = [knuckle],
      at = (t) => {
        const i = Math.min(n - 1, Math.floor(t * n));
        return P[i].clone().lerp(P[i + 1], t * n - i);
      };
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        a = turn + pip * smooth(0.3, 0.58, t) + dip * smooth(0.6, 0.88, t);
      P.push(
        P[j]
          .clone()
          .addScaledVector(G, (Math.cos(a) * l * SIZE) / n)
          .addScaledVector(IN, (Math.sin(a) * l * SIZE) / n),
      );
    }
    // slim, hardly thicker at the joints, a soft narrow end
    const thick = (t) => SIZE * r * (lerp(1, 0.6, t ** 1.2) + 0.03 * Math.exp(-(((t - PIECES[0]) / 0.09) ** 2)));
    palm.push(bone(pt(0.02, z * 0.42, 0), knuckle, 0.07 * SIZE, 0.047 * SIZE));
    fingers.push({
      P,
      long: l * SIZE,
      bones: P.slice(1).map((q, i) => bone(P[i], q, thick(i / n), thick((i + 1) / n))),
      joints: [knuckle, at(PIECES[0]), at(PIECES[1])],
      axis: V().crossVectors(G, IN).normalize(),
      marks: PIECES,
      way: G,
    });
  }
  {
    // the thumb: from its ball beside the wrist, along the hand, its last piece bent a little back
    const c = [pt(0.055, 0.042, 0.026), pt(0.2, 0.13, 0.055), pt(0.325, 0.18, 0.08), pt(0.468, 0.196, 0.094)],
      n = 12,
      P = Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n,
          q = t * 2,
          a = Math.min(1, Math.floor(q)),
          k = q - a,
          at = (j) => c[clamp(j, 0, 3)],
          p0 = at(a),
          p1 = at(a + 1),
          p2 = at(a + 2),
          p3 = at(a + 3);
        return V()
          .addScaledVector(p0, -0.5 * k + k * k - 0.5 * k ** 3)
          .addScaledVector(p1, 1 - 2.5 * k * k + 1.5 * k ** 3)
          .addScaledVector(p2, 0.5 * k + 2 * k * k - 1.5 * k ** 3)
          .addScaledVector(p3, -0.5 * k * k + 0.5 * k ** 3);
      }),
      thick = (t) => SIZE * lerp(0.044, 0.0255, t ** 1.25);
    palm.push(bone(c[0], c[1], 0.064 * SIZE, 0.05 * SIZE));
    const G = V().subVectors(c[2], c[1]).normalize(),
      over = IN.clone().multiplyScalar(0.75).addScaledVector(Z, -0.66);
    fingers.push({
      P,
      long: P[0].distanceTo(P[n]),
      bones: P.slice(1).map((q, i) => bone(P[i], q, thick(i / n), thick((i + 1) / n))),
      joints: [c[0], c[1], c[2]],
      axis: V().crossVectors(G, over).normalize(),
      marks: [0, 0.5],
      way: G,
      thumb: true,
    });
  }
  const palmOf = (x, y, z) => palm.reduce((m, B) => blend(m, far(B, x, y, z), 0.085), 9),
    one = (f, x, y, z) => f.bones.reduce((m, q) => Math.min(m, far(q, x, y, z)), 9);
  const whole = (x, y, z) =>
      blend(
        palmOf(x, y, z),
        fingers.reduce((m, f) => Math.min(m, one(f, x, y, z)), 9),
        0.045,
      ),
    grown = fingers.map((f) => (x, y, z) => blend(palmOf(x, y, z), one(f, x, y, z), f.thumb ? 0.07 : 0.035));
  // where along a finger a place is, in joints: 0 at the first, 1 at the second, 2 at the third, 3 at the end; under 0 in the palm
  const joint = (f, p) => {
    let best = 9,
      t = 0;
    f.bones.forEach((B, i) => {
      const q = clamp(V().subVectors(p, B.a).dot(B.w) / B.l),
        d = B.a.clone().addScaledVector(B.w, q).distanceTo(p);
      if (d < best) {
        best = d;
        t = (i + q) / f.bones.length;
      }
    });
    if (f.thumb)
      return t <= 0
        ? Math.max(0, 1 + V().subVectors(p, f.joints[1]).dot(f.way) / f.joints[0].distanceTo(f.joints[1]))
        : 1 + (t < 0.5 ? t / 0.5 : 1 + (t - 0.5) / 0.5);
    const [a, b] = f.marks;
    if (t <= 0) return V().subVectors(p, f.joints[0]).dot(f.way) / (f.long * a);
    return t < a ? t / a : t < b ? 1 + (t - a) / (b - a) : 2 + (t - b) / (1 - b);
  };
  return { s, W, F, D, IN, Z, pt, palm, fingers, palmOf, whole, grown, joint, bone, far };
}
export const HAND = { 1: make(1), '-1': make(-1) };
