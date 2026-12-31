// Head, ears and neck as one solid, like the body (flesh.js): how far any place is from her skin. Skull and face are cut out by the line of the jaw, the ears grow out of them, and all of it flows into the neck: there is no place where one piece is stuck into another.
// Measured on drawn sheets: from the side a round forehead, a hollow at the eyes, a small nose, the chin 0.28 behind its tip; the throat begins close behind the chin, and from the chin the jaw climbs, steeper and steeper, to the ear. (A chin further forward or a flat jaw makes a heavy, manly face as soon as she turns.)
import { SLIM, TAU, V, clamp, lerp, merge, sheet, smooth } from './build.js';
import { egg, skinOf, smin, table } from './flesh.js';
import { LOOK } from './look.js';
import { CLAUDE, VESPER } from './who.js';

const NARROW = 0.915 * SLIM,
  hyp = Math.hypot,
  smax = (a, b, k) => -smin(-a, -b, k),
  bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
// half width, front, back and the broadest place at every height; ROUND: the cut through the face, a calm front at the eyes that turns more and more into a wedge toward the mouth
// Claude's is round and soft: full from the eyes down to beside the mouth, where Clover's already runs to a point, with a small round chin that sits a little higher
const W0 = CLAUDE
  ? table([
      [1, 0.05],
      [0.97, 0.24],
      [0.8, 0.57],
      [0.5, 0.765],
      [0.2, 0.808],
      [-0.08, 0.795],
      [-0.28, 0.79],
      [-0.42, 0.77],
      [-0.56, 0.724],
      [-0.7, 0.632],
      [-0.8, 0.515],
      [-0.88, 0.38],
      [-0.94, 0.265],
      [-1, 0.165],
      [-1.1, 0.115],
    ])
  : VESPER
    ? table([
        [1, 0.05],
        [0.97, 0.24],
        [0.8, 0.57],
        [0.5, 0.765],
        [0.2, 0.8],
        [-0.08, 0.775],
        [-0.28, 0.742],
        [-0.42, 0.69],
        [-0.56, 0.612],
        [-0.7, 0.505],
        [-0.8, 0.41],
        [-0.88, 0.315],
        [-0.94, 0.232],
        [-1, 0.15],
        [-1.1, 0.11],
      ]) /* a grown face: lean cheeks under the cheekbones, one nearly straight line to a small chin */
    : table([
        [1, 0.05],
        [0.97, 0.24],
        [0.8, 0.57],
        [0.5, 0.765],
        [0.2, 0.805],
        [-0.08, 0.782],
        [-0.28, 0.765],
        [-0.42, 0.735],
        [-0.56, 0.68],
        [-0.7, 0.585],
        [-0.8, 0.475],
        [-0.88, 0.35],
        [-0.94, 0.245],
        [-1, 0.155],
        [-1.1, 0.11],
      ]);
const wide = (y) => W0(y) * NARROW * lerp(LOOK.face, 1, smooth(-0.15, 0.3, y)) * lerp(1, LOOK.jaw, smooth(-0.15, -0.85, y));
const F0 = table([
  [1, 0.05],
  [0.8, 0.5],
  [0.5, 0.745],
  [0.2, 0.83],
  [0.03, 0.832],
  [-0.12, 0.794],
  [-0.3, 0.76],
  [-0.42, 0.76],
  [-0.55, 0.762],
  [-0.66, 0.748],
  [-0.74, 0.724],
  [-0.82, 0.69],
  [-0.9, 0.66],
  [-0.95, 0.644],
  [-1, 0.612],
  [-1.1, 0.47],
]);
const front = (y) => F0(y) + 0.12 * (LOOK.chin - 1) * smooth(-0.7, -0.95, y);
const back = table([
    [1, -0.15],
    [0.8, -0.56],
    [0.5, -0.74],
    [0.2, -0.84],
    [-0.1, -0.83],
    [-0.35, -0.75],
    [-0.55, -0.62],
    [-0.8, -0.4],
    [-1.1, -0.2],
  ]),
  middle = table([
    [1, -0.05],
    [0.2, -0.08],
    [-0.3, -0.04],
    [-0.5, -0.02],
    [-0.6, 0.02],
    [-0.7, 0.1],
    [-0.8, 0.2],
    [-0.9, 0.32],
    [-1, 0.45],
    [-1.1, 0.45],
  ]);
const ROUND = table([
  [1, 2.2],
  [0.1, 2.3],
  [-0.16, 2.4],
  [-0.32, 2.42],
  [-0.46, 2.45],
  [-0.62, 2.4],
  [-0.8, 2.4],
  [-1.1, 2.0],
]);
// the underside: from the chin back to the corner of the jaw, up to the ear, and on along the base of the skull
const SHORT = CLAUDE ? 0.022 : 0,
  JAW0 = table([
    [-0.95, -0.22],
    [-0.8, -0.34],
    [-0.6, -0.47],
    [-0.4, -0.52],
    [-0.2, -0.53],
    [-0.08, -0.55],
    [0, -0.6],
    [0.12, -0.725],
    [0.275, -0.85],
    [0.42, -0.925],
    [0.6, -0.995],
    [0.95, -1.035],
  ]),
  JAW = (z) => JAW0(z) + SHORT * smooth(0.15, 0.6, z);

// Her profile, the line down the middle of the face: a hollow at the eyes, a short nose with its tip half way between eyes and mouth, and from there ONE stroke leaning back to a small crisp chin, in which the lips are hardly more than a notch. A nose that stands on an upright upper lip, or a blunt chin, looks old and hard from the side.
const LINE = table([
  [-0.08, 0.808],
  [-0.2, 0.798],
  [-0.3, 0.796],
  [-0.38, 0.812],
  [-0.44, 0.846],
  [-0.482, 0.874],
  [-0.51, 0.882],
  [-0.54, 0.868],
  [-0.6, 0.838],
  [-0.66, 0.816],
  [-0.7, 0.805],
  [-0.735, 0.786],
  [-0.77, 0.774],
  [-0.82, 0.738],
  [-0.88, 0.703],
  [-0.94, 0.677],
  [-1, 0.64],
  [-1.1, 0.52],
]);
// how broad that ridge is: narrow on the nose, round about the mouth, so that the mouth bends round it and is still seen from the side
const RIDGE = table([
  [-0.08, 0.05],
  [-0.3, 0.05],
  [-0.5, 0.075],
  [-0.58, 0.1],
  [-0.68, 0.15],
  [-0.8, 0.17],
  [-1.1, 0.15],
]);
const nose = (x, y) =>
  y > -0.08 ? 0 : (LINE(y) - F0(y)) * lerp(LOOK.nose, LOOK.lips, smooth(-0.55, -0.7, y)) * smooth(-0.08, -0.16, y) * bell(x, 0, RIDGE(y));
// sockets of the eyes, cheeks, and beside the mouth it draws in a little: full there, her far side swelled out between glasses and chin as soon as she was seen half from the side
const relief = (x, y) => {
  const a = Math.abs(x);
  return (
    nose(x, y) -
    0.03 * bell(a, 0.17, 0.11) * bell(y, -0.31, 0.15) -
    0.052 * bell(a, 0.42, 0.2) * bell(y, -0.17, 0.14) -
    0.042 *
      bell(a, 0.56, 0.17) *
      bell(
        y,
        -0.36,
        0.13,
      ) /* the outer half of the eye lies back, over the cheek: level with it, the eye that turns away swelled out of the line of her face */ +
    0.066 * LOOK.cheek * bell(a, 0.46, 0.19) * bell(y, -0.47, 0.14) -
    (CLAUDE ? 0.008 : 0.03) * bell(a, 0.31, 0.12) * bell(y, -0.72, 0.13)
  );
};

function slice(x, y, z) {
  const w = wide(y),
    m = middle(y);
  if (z > m) z -= relief(x, y) * smooth(m, m + 0.3, z);
  const up = z > m,
    d = up ? front(y) - m : m - back(y),
    e = up ? ROUND(y) : 2.1,
    ax = Math.abs(x),
    r = hyp(ax, z - m),
    rho = ((ax / w) ** e + (Math.abs(z - m) / d) ** e) ** (1 / e);
  return rho < 1e-4 ? -Math.min(w, d) : (rho - 1) * (r / rho);
}
// skull, face and jaw
export function skull(x, y, z) {
  const q = slice(x, y, z),
    g = (slice(x, y + 0.01, z) - q) / 0.01,
    d = q / Math.sqrt(1 + Math.min(9, g * g)),
    in_ = clamp(1 - (x / 0.28) ** 2) * smooth(0.62, 0.3, z);
  return smax(d, (JAW(z) - 0.012 * in_ - y) * 0.9, lerp(lerp(0.3, 0.1, smooth(-0.5, -0.1, z)), 0.035, smooth(0.3, 0.55, z)));
}
// One ear: it comes out through the hair, a long slim leaf that runs out, back and up into a fine point, its upper edge one calm arch, the lower one full at the lobe and then drawn in like the blade of a feather, with a rim, a hollow and a lobe. t: from its root (0) to its point (1); u: across it, up; q: through it, the front is over 0.
export const EARWAY = [0.8, 0.4, -0.3];
const EAR = (() => {
  const root = V(0.6 * LOOK.face, -0.33, -0.1),
    D = V(...EARWAY).normalize(),
    W = V(0, 1, 0).addScaledVector(D, -D.y).normalize();
  return { root, D, W, N: V().crossVectors(D, W), long: lerp(0.36, 1.2, LOOK.earPoint) * LOOK.ear, k: LOOK.ear };
})();
if (EAR.N.z < 0) EAR.N.negate();
const EUP = table([
    [0, 0.1],
    [0.18, 0.14],
    [0.36, 0.158],
    [0.5, 0.162],
    [0.64, 0.142],
    [0.76, 0.104],
    [0.88, 0.054],
    [1, 0.003],
  ]),
  ELOW = table([
    [0, 0.1],
    [0.2, 0.14],
    [0.3, 0.155],
    [0.38, 0.178],
    [0.45, 0.176],
    [0.53, 0.142],
    [0.62, 0.104],
    [0.72, 0.068],
    [0.84, 0.034],
    [1, 0.003],
  ]) /* round her lobe hangs below the edge, just where the ear comes out of the hair: the earring goes through it */,
  EDIP = table([
    [0, 0.1],
    [0.2, 0.13],
    [0.36, 0.138],
    [0.52, 0.128],
    [0.68, 0.092],
    [0.84, 0.044],
    [1, 0.003],
  ]),
  ETHICK = table([
    [0, 0.045],
    [0.4, 0.032],
    [0.8, 0.02],
    [1, 0.007],
  ]),
  lift = (t) => 0.17 * t * t - 0.07 * t;
const bowl = (t, u) => 1 - hyp((t - 0.5) / 0.36, (u - 0.01) / Math.max(0.01, (u > 0.01 ? EUP(t) : EDIP(t)) - 0.036)); // over 0 inside the rim
// a place on an ear, seen from her left; for what hangs on it
export const earAt = (t, u, q = 0) =>
  EAR.root
    .clone()
    .addScaledVector(EAR.D, t * EAR.long)
    .addScaledVector(EAR.W, ((u > 0 ? EUP(t) : ELOW(t)) * u + lift(t)) * EAR.k)
    .addScaledVector(EAR.N, q * EAR.k);
// the neck leans forward, is slim in the middle and spreads to the shoulders; two muscles run from behind the ears to the pit of the throat
const NX = table([
    [-0.3, 0.34],
    [-0.65, 0.285],
    [-0.9, 0.25],
    [-1.08, 0.245],
    [-1.27, 0.264],
    [-1.7, 0.27],
  ]),
  NF = table([
    [-0.3, 0.27],
    [-0.7, 0.25],
    [-0.9, 0.205],
    [-1.1, 0.13],
    [-1.3, 0.075],
    [-1.7, 0.05],
  ]),
  NB = table([
    [-0.3, -0.46],
    [-0.6, -0.385],
    [-0.9, -0.37],
    [-1.1, -0.405],
    [-1.3, -0.465],
    [-1.7, -0.5],
  ]);
export function neck(x, y, z) {
  const f = NF(y),
    b = NB(y),
    m = (f + b) / 2,
    half = ((f - b) / 2) * lerp(1, LOOK.neck, 0.6),
    turn = Math.abs(Math.atan2(x, z - m)),
    way = clamp((-0.6 - y) / 0.85),
    run = lerp(1.75, 0.3, way),
    k = 1 + 0.03 * bell(turn, run, 0.3) - 0.02 * bell(turn, run - 0.42, 0.26) * smooth(0.1, 0.4, way);
  const w = NX(y) * LOOK.neck * k,
    d = half * k,
    r = hyp(x, z - m),
    rho = hyp(x / w, (z - m) / d);
  return rho < 1e-4 ? -w : (rho - 1) * (r / rho);
}
const flow = (z) => 0.13 + 0.12 * smooth(-0.15, -0.45, z) + 0.09 * smooth(0.02, 0.16, z);
export const bust = (x, y, z) => {
  const h = skull(x, y, z);
  return y > -0.2 ? h : smin(h, neck(x, y, z), flow(z));
};

// how far forward the face is at a place seen from the front
export function faceZ(x, y) {
  const m = middle(y),
    k = clamp(1 - (Math.abs(x) / Math.max(1e-4, wide(y))) ** ROUND(y));
  return m + (front(y) - m) * k ** (1 / ROUND(y)) + relief(x, y);
}

// aux: how much a place belongs to the neck, the hollow of the ear, how near the head is
export function headGeometry() {
  const g = skinOf(bust, {
    box: [
      [-0.95, -1.62, -0.98],
      [0.95, 0.66, 1.06],
    ],
    cell: 0.021,
    exact: 3,
    skip: 1.25,
    cut: (p) => Math.min(0.6 - p.y, p.y + 1.56),
    lip: 0,
    paint: (p) => {
      const h = skull(p.x, p.y, p.z),
        n = p.y > -0.2 ? 1 : neck(p.x, p.y, p.z),
        of = p.y > -0.2 ? 0 : smooth(-0.035, 0.035, h - n) * smooth(0.55, 0.3, p.z);
      return {
        aux: [of, -1, h, 0],
        ink:
          1 -
          smooth(0.4, 0.28, Math.abs(p.x)) *
            smooth(0.012, 0.035, Math.abs(p.x)) *
            smooth(-0.05, -0.15, p.y) *
            smooth(-0.8, -0.7, p.y) *
            smooth(0, 0.3, p.z) /* no scratches beside the nose */,
      };
    },
  });
  // calm light on the face: an egg, not every bump of it
  const p = g.attributes.position,
    s = g.attributes.soft,
    n = g.attributes.normal,
    a = g.attributes.aux;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      egg = V(x * 0.92, y * 0.42 + 0.12, z * 0.95 + 0.12).normalize(),
      k = smooth(-0.1, 0.35, z) * (1 - a.getX(i)) * smooth(-1.02, -0.9, y);
    const of = a.getX(i),
      m = (NF(y) + NB(y)) / 2,
      own = V(n.getX(i), n.getY(i), n.getZ(i));
    if (of > 0) own.lerp(V(x / 0.0625, 0.8, (z - m) / 0.075).normalize(), of * 0.85);
    egg.lerp(own, 1 - k).normalize();
    s.setXYZ(i, egg.x, egg.y, egg.z);
  }
  return g;
}
// The ears. Each is one smooth skin round its own form (as a grid cut out of the formula its thin rim was ragged); its root lies inside the head. aux.y: over 0 in the shade under the rim and in the hollow
// It begins inside her hair and not in her head: whatever is further in showed as a bit of pink between the locks beside her face (BARE: from here on there is an ear)
const BARE = 0.232;
export function earGeometry() {
  return merge(
    [1, -1].map((s) =>
      sheet(
        72,
        72,
        (v, u) => {
          const t = lerp(BARE, 1, v),
            c = clamp(t),
            a = u * TAU,
            shut = Math.sqrt(smooth(BARE - 1e-4, BARE + 0.05, t)),
            C = Math.cos(a),
            S = Math.sin(a),
            up = (C > 0 ? EUP(c) : ELOW(c)) * Math.sign(C) * Math.abs(C) ** 0.9 * shut,
            h = ETHICK(c) * shut,
            b = bowl(c, up),
            scoop = S > 0 ? 0.034 * smooth(0, 0.35, b) * shut : 0,
            q = h * S - scoop;
          const p = EAR.root
              .clone()
              .addScaledVector(EAR.D, t * EAR.long)
              .addScaledVector(EAR.W, (up + lift(c)) * EAR.k)
              .addScaledVector(EAR.N, q * EAR.k),
            fold = 0.5 - hyp((c - 0.36) / 0.1, (up + 0.02) / 0.045) * 0.5;
          if (s < 0) p.x = -p.x;
          p.aux = [0, S > 0 ? Math.max(Math.min(b - 0.02, 0.2 - b + 0.4 * smooth(0, 0.1, up)), fold) : -1, 0.3, c];
          p.ink = 0.8 * smooth(0, 0.12, t);
          return p;
        },
        { flip: s < 0 },
      ),
    ),
  );
}
