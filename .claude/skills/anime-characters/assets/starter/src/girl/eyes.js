// The eyes as real parts. The face has a hole for each eye; behind it lies a hollow white, deeper still the iris (toon.js looks for it along the line of sight, so the lids cover it as one goes round her), and the lashes stand out from the face like a ledge.
// Everything is built twice, open and closed, and moves between the two when she blinks.
import * as THREE from 'three/webgpu';
import { SLIM, V, clamp, curve, lerp, merge, sheet, smooth } from './build.js';
import { faceZ } from './head.js';
import { LOOK } from './look.js';
import { CLAUDE, VESPER } from './who.js';

export const EYE = { x: 0.343 * LOOK.eyeApart * (0.35 + 0.65 * LOOK.face), y: -0.31 },
  WIDE = 1.06 * LOOK.eyeWide,
  HIGH = 1.07 * LOOK.eyeHigh,
  TILT = 0.015 + LOOK.eyeTilt,
  INNER = -0.205,
  OUTER = 0.225;
// Her look: the inner corner sits low and pointed, the lid is a long flat arch, fullest a little outside the middle, and comes down again to an outer corner hardly higher than the inner one: calm, straight ahead, a little proud.
// Claude's are rounder and more open: a high soft arch above, a full lower lid, the outer corner a little lower than the inner one: warm, awake, curious
// straight lines from point to point, only the corner itself a little broken (r): what is drawn with a ruler and not with a compass
const cut = (pts, r = 0.013) => {
  const f = (x) => {
    let i = 0;
    while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const [a, b] = [pts[i], pts[i + 1]];
    return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  };
  return (x) => {
    let s = 0;
    for (let k = -4; k <= 4; k++) s += f(x + (k / 4) * r);
    return s / 9;
  };
};
// Vesper's are narrow and cut with a straight edge: the lid runs almost level and cuts the top of the iris, the lower one is nearly flat too and only lightly drawn, a heavy straight stroke lies over it, thick already near the nose, and runs out into one level point; from the corner a short stroke falls down and inward. Every line is straight and meets the next in a corner: with round lids they were ovals, and she a cartoon. Slanted upward, with a hook at the inner end, she was angry and not proud
export const upper = VESPER
  ? cut([
      [INNER, -0.062],
      [-0.132, 0.012],
      [0.0, 0.021],
      [0.178, 0.032],
      [OUTER, 0.022],
    ])
  : CLAUDE
    ? curve([
        [INNER, -0.026],
        [-0.17, 0.026],
        [-0.11, 0.056],
        [-0.03, 0.073],
        [0.05, 0.075],
        [0.12, 0.062],
        [0.18, 0.034],
        [OUTER, -0.01],
      ])
    : curve([
        [INNER, -0.028],
        [-0.17, 0.02],
        [-0.11, 0.04],
        [-0.03, 0.054],
        [0.05, 0.058],
        [0.12, 0.054],
        [0.18, 0.04],
        [OUTER, 0.014],
      ]);
export const lower = VESPER
  ? cut([
      [INNER, -0.062],
      [-0.158, -0.1],
      [-0.1, -0.113],
      [0.1, -0.113],
      [0.15, -0.1],
      [0.202, -0.012],
      [OUTER, 0.022],
    ])
  : CLAUDE
    ? curve([
        [INNER, -0.026],
        [-0.18, -0.066],
        [-0.13, -0.099],
        [-0.06, -0.117],
        [0.02, -0.12],
        [0.09, -0.112],
        [0.15, -0.089],
        [0.195, -0.054],
        [OUTER, -0.01],
      ])
    : curve([
        [INNER, -0.028],
        [-0.18, -0.06],
        [-0.13, -0.09],
        [-0.06, -0.106],
        [0.02, -0.109],
        [0.09, -0.102],
        [0.15, -0.08],
        [0.195, -0.042],
        [OUTER, 0.014],
      ]);
export const shut = (x) => -0.062 + (x > -0.02 ? 0.95 : 0.8) * (x + 0.02) ** 2;
// closed in a laugh: the lower lid pushes up and the line is a bow the other way
export const glad = (x) => 0.012 - 1.75 * (x - 0.01) ** 2;

// a place given on the eye, o in front of the skin. Past the outer corner it leaves the round of the face and goes on almost straight: a lash does not lie down on the temple
const LAST = (EYE.x + WIDE * 0.19) * SLIM,
  E = 1e-3;
function spot(s, x, y, o = 0) {
  const X = (EYE.x + WIDE * x) * SLIM,
    Y = EYE.y + HIGH * y + TILT * x,
    k = Math.min(X, LAST),
    z = faceZ(k, Y),
    dx = (faceZ(k + E, Y) - faceZ(k - E, Y)) / (2 * E),
    dy = (faceZ(k, Y + E) - faceZ(k, Y - E)) / (2 * E),
    n = V(-dx * 0.6, -dy * 0.6, 1).normalize();
  return V(s * (X + n.x * o), Y + n.y * o, z + Math.max(-1.5, dx) * (X - k) + n.z * o);
}
// the same place on the skin itself, also round the temple
const skin = (s, x, y, o = 0) => {
  const X = (EYE.x + WIDE * x) * SLIM,
    Y = EYE.y + HIGH * y + TILT * x,
    dx = (faceZ(X + E, Y) - faceZ(X - E, Y)) / (2 * E),
    dy = (faceZ(X, Y + E) - faceZ(X, Y - E)) / (2 * E),
    n = V(-dx, -dy, 1).normalize();
  return V(s * (X + n.x * o), Y + n.y * o, faceZ(X, Y) + n.z * o);
};
// where the middle of the iris lies, and which way it looks: a little outward, like the eye itself
export const IRIS_AT = (() => {
  const p = spot(1, VESPER ? -0.004 : 0.0, VESPER ? -0.02 : -0.022, 0);
  return { p: [p.x, p.y, p.z - (VESPER ? 0.02 : 0.034)], turn: 0.32 };
})();

const span = (a, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const mark = (p, x, kind, low) => {
  p.aux = [x, kind, 0, low];
  return p;
};
// a drawn outline cut out of a thin plate that stands off the skin by o(x, y)
export function plate(s, pts, o, thick, kind, low = 0, where = spot) {
  const n = pts.length,
    pos = [],
    aux = [],
    idx = [],
    tri = THREE.ShapeUtils.triangulateShape(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      [],
    );
  for (const back of [0, 1])
    for (const [x, y] of pts) {
      const p = where(s, x, y, o(x, y) - back * thick);
      pos.push(p.x, p.y, p.z);
      aux.push(x, kind, 0, low);
    }
  for (const [a, b, c] of tri) idx.push(a, b, c, a + n, c + n, b + n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(i, j, i + n, j, j + n, i + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('soft', g.attributes.normal.clone());
  g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 4));
  g.setAttribute('more', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 2));
  g.setAttribute('net', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 2));
  return g;
}
// the outline of a stroke that swells and dies away
export function stroke(f, a, b, w, n = 28) {
  const up = [],
    dn = [];
  for (const x of span(a, b, n)) {
    const t = clamp((x - a) / (b - a)),
      k = Math.max(3e-4, (w(t) || 0) / 2),
      y = f(x),
      m = (f(x + 1e-3) - f(x - 1e-3)) / 2e-3,
      l = Math.hypot(1, m);
    up.push([x - (m / l) * k, y + k / l]);
    dn.push([x + (m / l) * k, y - k / l]);
  }
  return [...up, ...dn.reverse()];
}
const bow = (from, c, to, n = 6) =>
  span(0, 1, n)
    .slice(1)
    .map((t) => [0, 1].map((i) => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * c[i] + t * t * to[i]));

// kinds: 0 lash, 1 the wet edge of the lower lid, 2 the lower line, 3 the fold of the lid; a quarter more = a small point that is left out from the side, where it would be a crumb
function lids(c, line = shut) {
  const out = [],
    top = (x) => lerp(upper(x), line(x), c),
    low = (x) => lerp(lower(x), line(x), c),
    d = lerp(1, 0.3, c),
    e = top(OUTER);
  const band = VESPER
      ? cut(
          [
            [0, 0.1],
            [0.17, 0.5],
            [0.55, 0.66],
            [0.86, 0.76],
            [1, 0.48],
          ],
          0.03,
        )
      : CLAUDE
        ? curve([
            [0, 0.06],
            [0.12, 0.16],
            [0.35, 0.36],
            [0.56, 0.5],
            [0.75, 0.48],
            [0.9, 0.3],
            [1, 0.1],
          ])
        : curve([
            [0, 0.12],
            [0.12, 0.27],
            [0.35, 0.66],
            [0.56, 0.96],
            [0.75, 0.9],
            [0.9, 0.66],
            [1, 0.36],
          ]),
    ledge = curve([
      [0, 0.004],
      [0.2, 0.009],
      [0.45, 0.026],
      [0.75, 0.04],
      [1, 0.03],
    ]);
  const at = ([x, y]) => {
      const q = Math.min(x, OUTER);
      return [x, top(q) + (y - upper(q)) * (y > 0.085 || x > OUTER ? d : 1)];
    },
    shape = (p) => {
      const r = [p[0]];
      for (let i = 1; i < p.length; i += 2) r.push(...bow(p[i - 1], p[i], p[i + 1]));
      return r.map(at);
    };
  for (const s of [1, -1]) {
    // the ledge: from inside the opening out over the lid, forward, and back to the skin above
    out.push(
      sheet(56, 6, (v, u) => {
        const x = lerp(INNER, OUTER, v),
          m = (top(x + 1e-3) - top(x - 1e-3)) / 2e-3,
          l = Math.hypot(1, m),
          k = 0.056 * band(v) * lerp(1, 0.55, c),
          f = ledge(v),
          i = Math.round(u * 6) % 6,
          h = [-0.006, -0.008, k * 0.3, k * 0.75, k, k * 0.55][i],
          o = [-0.014, 0.004 + f * 0.4, f, f * 0.72, 0.002, -0.012][i];
        return mark(spot(s, x - (m / l) * h * 0.8, top(x) + h / l, o), x, 0, 0);
      }),
    );
    // the root of the lashes: a dark skirt from the edge of the opening in the skin out to the ledge, along the outer half of the lid, round the corner and a little back along the lower one. Without it the lashes hung in the air: on the eye that turns away a broad strip of skin stood between them and the white
    out.push(
      sheet(
        80,
        4,
        (v, u) => {
          const turn = 0.66,
            up = v < turn,
            x = up ? lerp(-0.06, OUTER, v / turn) : lerp(OUTER, 0.1, (v - turn) / (1 - turn)),
            line = up ? top : low,
            i = Math.round(u * 4),
            X = clamp(x, INNER + 2e-3, OUTER - 4e-3),
            m = (line(X + 1e-3) - line(X - 1e-3)) / 2e-3,
            l = Math.hypot(1, m) * (up ? 1 : -1),
            t = (x - INNER) / (OUTER - INNER),
            full =
              smooth(0, 0.25, v) *
              (CLAUDE
                ? 1 - smooth(turn + 0.01, turn + 0.17, v) /* no dark line round the corner: painted eyes made her hard */
                : 1 - smooth(turn + 0.12, 1, v)),
            at = (h, o, where) => where(s, x - (m / Math.abs(l)) * h * (up ? 0.8 : -1), line(x) + h / l, o);
          if (i < 2) return mark(at(-0.002, i ? -0.001 : -0.014, skin), x, 0, up ? 0 : 1);
          const far = at(0.056 * band(t) * lerp(1, 0.55, c) * 0.34 * full, ledge(t) * 0.82 * full, spot),
            low1 = at(0.026 * full * lerp(1, 0.5, c), 0.012 * full, skin),
            end = far.lerp(low1, smooth(turn - 0.09, turn + 0.03, v)),
            root = at(-0.002, -0.002, skin);
          return mark(root.lerp(end, [0, 0, 0.5, 0.95, 1][i]), x, 0, up ? 0 : 1);
        },
        { closed: false },
      ),
    );
    const away = (x) => (VESPER ? 0.014 + 0.01 * smooth(0.12, 0.28, x) : 0.018 + 0.022 * smooth(0.12, 0.28, x));
    // the wing: one long lash up and out, a second under it, a short third; two small points on the ledge; the inner end is a hook that dips down
    for (const p of VESPER
      ? [
          [
            [0.1, 0.066],
            [0.2, 0.069],
            [0.288, 0.07],
            [0.244, 0.046],
            [0.216, -0.008],
            [0.17, 0.02],
            [0.1, 0.05],
          ],
        ]
      : CLAUDE
        ? [
            [
              [0.12, 0.07],
              [0.19, 0.056],
              [0.25, 0.05],
              [0.224, 0.032],
              [0.214, 0.01],
              [0.186, 0.032],
              [0.12, 0.056],
            ],
          ]
        : [
            [
              [0.1, 0.102],
              [0.2, 0.082],
              [0.305, 0.078],
              [0.245, 0.045],
              [0.212, 0.01],
              [0.17, 0.03],
              [0.1, 0.07],
            ],
            [
              [0.196, 0.034],
              [0.24, 0.016],
              [0.287, 0.018],
              [0.244, -0.004],
              [0.212, -0.012],
            ],
          ])
      out.push(plate(s, shape(p), away, 0.016, 0));
    if (!CLAUDE && !VESPER)
      for (const p of [
        [
          [0.066, 0.098],
          [0.1, 0.126],
          [0.15, 0.142],
          [0.118, 0.12],
          [0.112, 0.09],
        ],
        [
          [-0.002, 0.095],
          [0.022, 0.122],
          [0.06, 0.138],
          [0.042, 0.118],
          [0.036, 0.09],
        ],
      ])
        out.push(plate(s, shape(p), (x, y) => 0.028 + 0.3 * Math.max(0, y - top(x) - 0.04), 0.02, 0.25));
    if (!CLAUDE && !VESPER)
      out.push(
        plate(
          s,
          shape([
            [-0.135, lerp(0.05, 0.026, c)],
            [-0.19, lerp(0.02, -0.004, c)],
            [lerp(-0.232, -0.212, c), lerp(-0.046, -0.03, c)],
            [-0.196, lerp(-0.008, -0.022, c)],
            [-0.12, lerp(0.038, 0.03, c)],
          ]),
          () => 0.01,
          0.012,
          0,
        ),
      );
    // the wedge that closes the outer side
    const low1 = lerp(CLAUDE ? -0.042 : VESPER ? -0.09 : -0.07, e - 0.02, c),
      ax = CLAUDE ? 0.206 : VESPER ? 0.19 : 0.17,
      a = [ax, top(ax) - 0.004],
      b = [lerp(CLAUDE ? 0.214 : VESPER ? 0.158 : 0.16, 0.2, c), low1 - 0.004 * (1 - c)],
      g = [VESPER ? 0.216 : 0.228, e + 0.012 * d];
    out.push(
      plate(
        s,
        [
          a,
          ...bow(a, [VESPER ? 0.196 : 0.206, lerp(VESPER ? -0.03 : -0.012, e, c)], b),
          ...bow(b, [0.21, lerp(VESPER ? -0.028 : -0.05, e, c)], g),
          [0.2, top(0.2) + 0.02],
        ],
        () => 0.014,
        0.02,
        0,
      ),
    );
    // the fold of the lid, a fine line that follows it from a little above
    out.push(
      plate(
        s,
        stroke(
          (x) => lerp(upper(x), top(x), 0.6) + (VESPER ? 0.056 * band((x - INNER) / (OUTER - INNER)) + 0.022 : 0.062 + 0.012 * smooth(0, 0.2, x)),
          VESPER ? -0.13 : -0.1,
          0.17,
          (t) => 0.0068 * Math.sin(t * Math.PI) ** 0.5,
        ),
        () => 0.004,
        0.008,
        3,
      ),
    );
    // Vesper's brow: two straight strokes under the fringe with a corner in the outer third, lower toward the nose, thin at the end
    if (VESPER)
      out.push(
        plate(
          s,
          stroke(
            cut(
              [
                [-0.2, 0.108],
                [0.1, 0.148],
                [0.27, 0.122],
              ],
              0.02,
            ),
            -0.18,
            0.25,
            (t) => 0.0185 * smooth(0, 0.1, t) * (1 - 0.86 * smooth(0.4, 1, t)),
          ),
          () => 0.024,
          0.012,
          0,
        ),
      );
    // the lower lid: its wet edge goes back into the eye, a line lies under it that touches neither corner, and two lashes at the outer end
    out.push(
      sheet(
        48,
        3,
        (v, u) => {
          const x = lerp(INNER, 0.215, v) /* its outer end is dark (toon.js): the root of the lashes, which closes the corner */,
            i = Math.round(u * 3);
          return mark(skin(s, x, low(x) + [-0.005, 0.003, 0.003, -0.004][i], [0.001, 0.002, -0.006, -0.012][i]), x, 1, 1);
        },
        { closed: false },
      ),
    );
    out.push(
      plate(
        s,
        stroke(
          (x) => low(x) - 0.006,
          VESPER ? -0.08 : -0.12,
          VESPER ? 0.14 : 0.12,
          (t) => (CLAUDE ? 0.0095 : VESPER ? 0.0105 : 0.0135) * (1 - 0.6 * c) * Math.sin(t * Math.PI) ** 0.5,
        ),
        (x) => (VESPER ? 0.018 : 0.001 + 0.011 * smooth(-0.12, 0, x)),
        0.012,
        2,
        1,
      ),
    );
    for (const [x, k0] of VESPER
      ? []
      : CLAUDE
        ? [[0.122, 0.013]] /* two of them looked like thorns on her */
        : [
            [0.104, 0.019],
            [0.13, 0.016],
          ]) {
      const y = low(x),
        k = k0 * (1 - c),
        q = [
          [x - 0.014, y],
          [x + 0.02, y - k],
          [x + 0.012, y + 0.004],
        ];
      out.push(
        plate(
          s,
          [q[0], ...bow(q[0], [x + 0.008, y - k * 0.4], q[1]), ...bow(q[1], [x + 0.016, y - k * 0.3], q[2])],
          () => lerp(0.014, -0.03, c),
          0.01,
          2.25,
          1,
        ),
      );
    }
  }
  return merge(out);
}
export function lidGeometry() {
  const g = lids(0);
  g.setAttribute('shut', lids(1).attributes.position);
  g.setAttribute('glad', lids(1, glad).attributes.position);
  return g;
}

// the hollow behind the opening: at its border close under the skin, deep in the middle. aux: the place on the eye
export const whiteGeometry = () =>
  merge(
    [1, -1].map((s) =>
      sheet(
        20,
        28,
        (v, u) => {
          const x = lerp(INNER - 0.03, OUTER + 0.012, u),
            y = lerp(0.1, -0.145, v),
            r = clamp(1 - ((x - 0.01) / 0.255) ** 2 - ((y + 0.025) / 0.15) ** 2),
            p = skin(
              s,
              x,
              y,
              -0.007 - 0.03 * Math.sqrt(r) * (1 - smooth(-0.05, 0.13, x)) - 0.006 * smooth(0, 0.13, x),
            ); /* outward it comes up to the lids like a real eye: hollow there, its wall was seen as a broad pale gap as soon as she turned away */
          p.aux = [x, y, s, 0];
          return p;
        },
        { closed: false },
      ),
    ),
  );

// upper lid, lower lid and the closed line over x, for the shader
export const LIDS = { x0: -0.25, x1: 0.27, n: 256 };
export function lidMap() {
  const d = new Uint16Array(LIDS.n * 4),
    h = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < LIDS.n; i++) {
    const x = lerp(LIDS.x0, LIDS.x1, (i + 0.5) / LIDS.n),
      off = Math.max(0, INNER - x, x - OUTER) * 4,
      q = clamp(x, INNER, OUTER);
    d.set([h(upper(q) - off), h(lower(q) + off), h(shut(q)), h(glad(q))], i * 4);
  }
  const t = new THREE.DataTexture(d, LIDS.n, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
