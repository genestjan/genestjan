// What Vesper wears: a black suit cut close to her. A blazer with wide satin lapels that closes with one button at the waist, a white shirt, a dark red tie, a pencil skirt, sheer black stockings and black heels with a red sole.
// Black on black lives from its edges: satin beside wool, a thin red line along every hem, white only at the collar and the wrists, and little gold: the morning star on lapel, tie and cuffs.
// Built like the other wardrobes (../body.js): fitted pieces are the shape of her body a little larger, cut with clean edges.
import { abs, atan, attribute, dot, float, floor, fract, fwidth, length, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { TAU, V, clamp, cord, curve, lerp, merge, panel, sheet, smooth } from '../build.js';
import { J, LIMB, lower, onto, part, ring, skinOf, slope, smin, spine, upper } from '../flesh.js';
import { NETS } from '../cloth.js';
import { HAND } from '../hand.js';
import { col, line, over } from '../toon.js';
import { starShape } from './star.js';

const S = [1, -1],
  bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2)),
  hyp = Math.hypot,
  fold = (x) => Math.abs(Math.sin(x / 2));
// [in the light, in the shade]
const WOOL = ['#2c2a35', '#17161e'],
  SATIN = ['#45424f', '#1d1b25'],
  SKIRT = ['#292732', '#15141b'],
  WHITE = ['#f6f2f3', '#bdb4c4'],
  RED = ['#b3202f', '#680f1d'],
  WINE = ['#8c1625', '#4c0a16'],
  PATENT = ['#26242c', '#0f0e13'],
  DARK = '#060508',
  PALE = '#6f6678',
  GOLDEN = '#4a2c14';
const reach = (b, p) => ((p.x - b.A.x) * b.d.x + (p.y - b.A.y) * b.d.y + (p.z - b.A.z) * b.d.z) / (b.l * b.l),
  gone = (b, p) => {
    const t = clamp(reach(b, p));
    return hyp(p.x - b.A.x - b.d.x * t, p.y - b.A.y - b.d.y * t, p.z - b.A.z - b.d.z * t);
  };
const frameOf = (b, near = V(0, 0, 1)) => {
  const d = b.d.clone().normalize(),
    n = near.clone().addScaledVector(d, -near.dot(d)).normalize();
  return { d, n, m: V().crossVectors(d, n) };
};

export function createSuit(toon, cloth) {
  const { stuff, plain, gold } = toon,
    parts = [];
  let mode = 'body';
  const set = toon.mode,
    add = (geo, mat, { net = null, ink = DARK, k = 1 } = {}) => parts.push({ geo: Array.isArray(geo) ? merge(geo) : geo, mat, net, ink, k, mode });
  toon = Object.assign(Object.create(toon), {
    mode: (m) => {
      mode = m;
      set(m);
    },
  }); // mode: 'arm', 'hand' and 'left' move with her arms (arm.js)
  const G = { ink: GOLDEN, k: 0.45 },
    dye = (a, b, k) => ({ base: mix(col(a[0]), col(b[0]), k), shade: mix(col(a[1]), col(b[1]), k) });
  const deep = attribute('more', 'vec2').x,
    inFold = (k = 0.55) => over(deep.sub(k));
  // a pressed crease: a thin wedge from one place on her front to another
  const crease = (P, x0, y0, x1, y1, w, bow = 0) => {
      const dx = x1 - x0,
        dy = y1 - y0,
        l = hyp(dx, dy),
        x = P.x.sub(x0),
        y = P.y.sub(y0),
        t = x
          .mul(dx)
          .add(y.mul(dy))
          .div(l * l),
        d = x.mul(dy).sub(y.mul(dx)).div(l),
        h = t.clamp(0, 1);
      return over(
        h
          .mul(h.oneMinus())
          .mul(h.oneMinus())
          .mul(6.75 * w)
          .sub(abs(d.sub(h.mul(h.oneMinus()).mul(4 * bow))))
          .sub(0.0035),
      );
    },
    all = (P, L) =>
      L.map((c) => crease(P, ...c))
        .reduce((a, b) => max(a, b))
        .mul(0.6);

  const SHIRT = upper(0.75),
    COAT = upper(0.85),
    HIPS = lower(0.8),
    off = 0.105;
  const nearArm = (p) => (part.trunk(p.x, p.y, p.z, 0.4) - part.arm(p.x > spine(p.y) ? 1 : -1, p.x, p.y, p.z)) * 0.5 + 0.06 * smooth(-2.3, -2.7, p.y),
    armX = curve([
      [-3.2, 3],
      [-2.95, 2.2],
      [-2.7, 1.32],
      [-2.5, 1.2],
      [-2.2, 1.3],
      [-1.5, 1.4],
    ]) /* only at the shoulder is what lies far out arm: further down that cut a hole into the side of her jacket */,
    arm = (p) =>
      Math.max(Math.min(nearArm(p), (Math.abs(p.x - spine(p.y)) - 0.74) * 1.2), p.y < -4.2 ? -9 : (Math.abs(p.x - spine(p.y)) - armX(p.y)) * 0.8);
  const FR = Object.fromEntries(S.map((s) => [s, ['upper', 'fore'].map((k) => frameOf(LIMB[s][k], V(-s * 0.3, 0, 1)))])),
    q0 = V(),
    alongArm = (s, p) => {
      const U = LIMB[s].upper,
        F = LIMB[s].fore;
      return gone(U, p) < gone(F, p) ? reach(U, p) : 1 + reach(F, p);
    },
    round = (s, k, p) => {
      const fr = FR[s][k],
        b = k ? LIMB[s].fore : LIMB[s].upper;
      return Math.atan2(q0.subVectors(p, b.A).dot(fr.m), q0.dot(fr.n));
    };
  const armBox = (s, y0, y1) => [
    [Math.min(J.elbow[s].x, J.wrist[s].x, J.shoulder[s].x) - 0.55, y0, -1.25],
    [Math.max(J.elbow[s].x, J.wrist[s].x, J.shoulder[s].x) + 0.55, y1, 0.75],
  ];
  const held = (s, p) => {
    const U = LIMB[s].upper,
      u = reach(U, p) * U.l,
      d = arm(p);
    return smooth(-0.14, 0.62, u) * lerp(smooth(-0.04, 0.32, d), smooth(-0.05, 0.08, d), smooth(0.3, 0.75, u));
  };

  // the shape under the pencil skirt: cloth spans from leg to leg, a round bar between the two thighs at every height
  const mid = (s, y) => {
    const b = LIMB[s].thigh,
      t = clamp((b.A.y - y) / (b.A.y - b.B.y)),
      k = Math.sin(t * Math.PI);
    return [b.A.x + b.d.x * t + b.bend[0] * k, b.A.z + b.d.z * t + b.bend[1] * k, b.r(t)];
  };
  const TOP = -3.96,
    LOW = -7.72,
    wrap = (x, y, z) => {
      const a = mid(-1, y),
        b = mid(1, y),
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)),
        h = Math.max(0, y + 5.4);
      return hyp(x - a[0] - dx * u, z - a[1] - dz * u, h) - lerp(a[2], b[2], u);
    },
    TUBE = (x, y, z) => smin(part.trunk(x, y, z, 0.9), wrap(x, y, z), 0.3);
  // ---- the shirt: only collar, front and cuffs are ever seen
  const shirt = (p) =>
    Math.min(
      -1.38 - 0.33 * bell(Math.atan2(p.x, p.z + 0.17), 0, 0.62) - p.y,
      -arm(p) - 0.1,
      p.y + 4.2,
      p.y > -1.75
        ? 9
        : Math.min((p.z + 0.25) * 2, 0.64 - Math.abs(p.x - spine(p.y)) /* only behind the opening: further out it showed white under her arm */),
    );
  add(
    skinOf(SHIRT, {
      box: [
        [-1.1, -4.3, -0.9],
        [1.1, -1.1, 1.15],
      ],
      cell: 0.036,
      off: 0.03,
      cut: shirt,
      lip: 0.02,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.7, z + 0.2) * 0.7 + 0.3 * SHIRT(x, y, z),
      paint: (p) => ({ aux: [p.x - spine(p.y), 0, 0, 0] }),
    }),
    stuff(
      null,
      ({ aux, P }) => ({
        ...dye(WHITE, WHITE, 0),
        dark: all(P, [
          [0.42, -2.2, 0.12, -2.35, 0.02, 0.02],
          [-0.4, -2.28, -0.12, -2.45, 0.02, -0.02],
          [0.3, -3.1, 0.08, -3.3, 0.018, 0.02],
        ]).mul(step(0, P.z)),
        ink: line(abs(aux.x).sub(0.15), 0.004).mul(step(0, P.z)).mul(step(P.y, -2.0)).mul(0.4),
      }),
      { one: true, soft: true },
    ),
    { ink: PALE },
  );
  // her throat, where the collar opens
  add(
    skinOf(upper(0), {
      box: [
        [-0.6, -2.1, -0.75],
        [0.6, -1.22, 0.5],
      ],
      cell: 0.026,
      off: 0,
      cut: (p) =>
        Math.min(
          -1.3 - p.y,
          p.y + 2.0,
          0.27 + 1.2 * smooth(-1.6, -1.8, p.y) - Math.abs(p.x),
        ) /* it begins high on her neck and goes all round it: from above one looked into a dark gap behind the collar */,
      lip: 0,
      calm: (x, y, z) => z + 0.4 * y,
    }),
    toon.skin(),
    { ink: '#8d5a52', k: 0 },
  );
  // the collar: it stands round her neck and falls outward into two long points
  for (const s of S) {
    const low = curve([
        [0, -1.72],
        [0.16, -1.84],
        [0.42, -2.0],
        [0.62, -1.86],
        [1.0, -1.72],
        [1.8, -1.62],
        [2.6, -1.58],
        [Math.PI, -1.57],
      ]),
      top = curve([
        [0, -1.66],
        [0.3, -1.52],
        [0.75, -1.4],
        [1.4, -1.3],
        [Math.PI, -1.25],
      ]); /* it stands: high at the sides and behind, open only at the throat */
    const SF = (u, v) => {
      const a = lerp(0.03, Math.PI + 0.02, u),
        y = lerp(top(a), low(a), v),
        lean = 0.06 * smooth(0, 0.6, u);
      return onto(
        SHIRT,
        V(spine(y) + s * Math.sin(a) * 0.55, y - lean * 0, -0.17 + Math.cos(a) * 0.62),
        lerp(0.045, 0.1, smooth(0, 0.6, v)) - 0.03 * smooth(0.75, 1, v),
        7,
      );
    };
    add(
      panel(SF, { rows: 16, cols: 60, thick: 0.03, out: (p) => V(p.x, 0.25, p.z + 0.17) }),
      stuff(
        null,
        ({ aux }) => {
          const e = min(aux.x, aux.y);
          return { ...dye(WHITE, WHITE, 0), ink: line(e.sub(0.035), 0.0035).mul(0.45) };
        },
        { one: true, soft: true },
      ),
      { ink: '#3b3444', k: 0.8 },
    );
  }

  // ---- the tie: a small firm knot, a blade that lies over her chest and goes down into the blazer
  {
    const T = (x, y, o) => {
        const X = spine(y) + x,
          f = (z) =>
            Math.min(
              COAT(X, y, z) - 0.02,
              SHIRT(X, y, z) - lerp(0.075, 0.035, smooth(-1.95, -2.5, y)) /* a step here broke the tie under its knot */,
            );
        let a = 1.6;
        while (a > -0.5 && f(a) > o) a -= 0.04;
        let b = a + 0.04;
        for (let i = 0; i < 12; i++) {
          const m = (a + b) / 2;
          if (f(m) > o) b = m;
          else a = m;
        }
        return V(X, y, b);
      } /* looked for straight from the front: moved along the slope it slid sideways and tore */,
      broad = curve([
        [-1.78, 0.062],
        [-2.0, 0.088],
        [-2.8, 0.128],
        [-3.6, 0.15],
        [-4.1, 0.155],
      ]);
    const red = ({ aux, P }) => {
      const e = aux.x,
        g = P.x.add(P.y).mul(4.6),
        stripe = max(over(float(0.1).sub(abs(fract(g).sub(0.5)))), line(fract(g).sub(0.72), 0.022));
      return { ...dye(RED, WINE, stripe.mul(0.75)), ink: line(e.sub(0.016), 0.003).mul(0.5) };
    };
    add(
      panel(
        (u, v) => {
          const y = lerp(-1.8, -3.68, v);
          return T((u - 0.5) * 2 * broad(y), y, (0.035 + 0.025 * Math.cos((u - 0.5) * 2.6)) * smooth(1.02, 0.8, v));
        },
        { rows: 70, cols: 12, thick: 0.03, out: () => V(0, 0, 1) },
      ),
      stuff(null, red, { one: true }),
      { ink: '#2a050b', k: 0.8 },
    );
    const at = onto(SHIRT, V(0, -1.7, 0.8), 0.09, 9),
      n = slope(SHIRT, at).normalize(),
      dn = V(0, -1, 0).addScaledVector(n, n.y).normalize();
    add(
      sheet(22, 28, (v, u) => {
        const a = u * TAU,
          w = lerp(0.135, 0.078, smooth(0, 1, v)),
          lid = v === 0 || v === 1 ? 0 : Math.min(1, 6 * Math.min(v, 1 - v) + 0.45),
          pw = (x) => Math.sign(x) * Math.abs(x) ** 0.7,
          p = at
            .clone()
            .addScaledVector(dn, (v - 0.5) * 0.26)
            .addScaledVector(V(1, 0, 0), pw(Math.cos(a)) * w * lid)
            .addScaledVector(n, 0.075 * pw(Math.sin(a)) * lid);
        p.aux = [0.05, 0, 0, 0];
        return p;
      }),
      stuff(null, red, { one: true }),
      { ink: '#2a050b', k: 0.8 },
    );
    {
      const c = T(0, -2.62, 0.095),
        m = slope(COAT, c).normalize();
      add(starShape(c, m, 0.088, { h: 0.22 }), gold(), G);
    }
  }

  // ---- the blazer. openAt: how far each front edge lies from the middle: the deep V, one button at the waist, and below it the fronts part again
  const openAt = curve([
      [-5.4, 0.72],
      [-5.05, 0.47],
      [-4.7, 0.25],
      [-4.35, 0.09],
      [-4.08, 0.005],
      [-3.9, -0.03],
      [-3.72, -0.01],
      [-3.4, 0.085],
      [-2.9, 0.215],
      [-2.4, 0.325],
      [-2.0, 0.39],
      [-1.7, 0.42],
      [-1.4, 0.42],
    ]),
    HEM = -5.12,
    soft3 = (a, b, k = 0.3) => {
      const h = Math.max(k - Math.abs(a - b), 0) / k;
      return Math.min(a, b) - h * h * k * 0.25;
    };
  const neckD = (p) => (p.y > -2.1 ? hyp(p.x, (p.z + 0.19) * 0.94) - 0.5 : 9),
    gap = (p) => (p.z > -0.3 ? Math.abs(p.x - spine(p.y)) - openAt(p.y) + 1.2 * smooth(0.05, -0.3, p.z) : 9),
    hem = (p) => p.y - HEM - 0.05 * smooth(0, -0.8, p.z),
    blazer = (p) =>
      Math.min(
        soft3(hem(p), gap(p)),
        neckD(p),
        Math.max(
          0.03 - arm(p),
          0.6 * smooth(-2.05, -2.4, p.y) - 0.1,
        ) /* an opening for the arm only at the shoulder. Further down it is whole: cut where the hanging arm lies, it stood open as soon as she put her hand to her waist */,
      );
  const JACKET = (x, y, z) => {
    const u = smooth(-2.0, -2.35, y) /* below the armhole her trunk alone, without the arms */,
      c = u >= 1 ? part.trunk(x, y, z, 0.85) : u <= 0 ? COAT(x, y, z) : lerp(COAT(x, y, z), part.trunk(x, y, z, 0.85), u),
      k = smooth(-3.95, -4.35, y);
    return k ? lerp(c, smin(c, TUBE(x, y, z) + 0.03, 0.12), k) : c;
  }; /* over the hips it lies on the skirt, or the skirt comes out through it */
  const flare = (x, y, z) => 0.075 * smooth(-4.1, -5.1, y) - 0.03 * bell(y, -4.0, 0.3);
  const front = (P) => step(0.02, P.z),
    chalk = (P) => {
      const x = P.x.sub(P.y.add(4).mul(-0.012)),
        z = P.z.add(0.25),
        a = atan(x, z),
        n = 46,
        r = x
          .mul(x)
          .add(z.mul(z))
          .sqrt()
          .mul(TAU / n);
      return line(
        fract(a.mul(n / TAU))
          .sub(0.5)
          .mul(r),
        0.0032,
      )
        .mul(smoothstep(0.03, 0.012, fwidth(P.y)))
        .mul(0.2);
    }; /* fine stripes, counted round her: they draw together at the waist as in a tailored jacket; cut straight through her they made rings on her side */
  add(
    skinOf(JACKET, {
      box: [
        [-1.95, -5.4, -1.65],
        [1.95, -1.2, 1.45],
      ],
      cell: 0.034,
      off,
      cut: blazer,
      lip: 0.05,
      bump: flare,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.75, z + 0.25) * 0.5 + 0.55 * JACKET(x, y, z),
      paint: (p) => ({ aux: [Math.min(soft3(hem(p), gap(p)), neckD(p)), Math.abs(p.x - spine(p.y)), hem(p), p.x - spine(p.y)] }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const x = aux.y,
          y = P.y,
          f = front(P),
          rim = over(float(0.02).sub(aux.x)),
          sewn = line(aux.x.sub(0.062), 0.0035).mul(0.55),
          dart = line(
            x.sub(
              float(0.56)
                .add(smoothstep(-4.0, -2.9, y).mul(0.02))
                .add(smoothstep(-4.0, -5.1, y).mul(0.14)),
            ),
            0.0045,
          )
            .mul(step(y, -3.0))
            .mul(f),
          behind = line(x, 0.006).mul(f.oneMinus()),
          inner = line(
            x.sub(
              float(0.5)
                .add(smoothstep(-4.0, -5.1, y).mul(0.12))
                .add(smoothstep(-4.0, -2.3, y).mul(0.1)),
            ),
            0.0045,
          ).mul(f.oneMinus());
        // flaps of the two pockets, and the small slanted one on her chest
        const lean = y.add(4.62).sub(x.sub(0.75).mul(0.16)),
          side = max(float(0.62).sub(x), P.z.add(0.22).negate()) /* from the front of her hip round to its side */,
          flap = max(side, abs(lean).sub(0.062)),
          pocket = line(flap, 0.0065),
          chest = max(abs(aux.w.sub(0.73)).sub(0.15), abs(y.add(2.92).sub(aux.w.sub(0.73).mul(0.12))).sub(0.03)),
          breast = line(chest, 0.006).mul(f);
        const c = dye(WOOL, RED, rim.mul(0.9)),
          flapped = over(flap.negate()).mul(0.35);
        return {
          base: mix(mix(c.base, col('#77738a'), chalk(P)), col(SATIN[0]), flapped),
          shade: mix(mix(c.shade, col('#4a475a'), chalk(P)), col(SATIN[1]), flapped),
          ink: max(max(sewn, dart), max(max(behind, inner), max(pocket, breast))),
          dark: all(P, [
            [0.62, -3.86, 0.14, -3.93, 0.03, 0.03],
            [-0.62, -3.82, -0.14, -3.9, 0.03, -0.03],
            [0.58, -4.12, 0.16, -4.0, 0.024, -0.02],
            [-0.58, -4.1, -0.16, -3.98, 0.024, 0.02],
            [0.92, -2.5, 0.72, -2.72, 0.03, 0.02],
            [-0.94, -2.52, -0.72, -2.74, 0.03, -0.02],
          ]).mul(f),
        };
      },
      { one: true },
    ),
    { ink: DARK },
  );

  // ---- lapels and collar in satin. The lapel is broad and ends in a point that looks up to her shoulder; above it a notch, then the collar that goes round behind her neck
  const outer = curve([
    [-3.86, 0.0],
    [-3.6, 0.13],
    [-3.2, 0.36],
    [-2.8, 0.55],
    [-2.45, 0.67],
    [-2.2, 0.735],
    [-2.05, 0.76],
    [-1.8, 0.72],
    [-1.4, 0.6],
  ]);
  const lapel = (p) => {
    const x = Math.abs(p.x - spine(p.y)),
      inn = p.z > -0.05 ? x - openAt(p.y) + 0.012 : 9,
      seam = p.y + 2.005 - 0.16 * (x - 0.5),
      open = 0.004 + 0.1 * Math.max(0, x - 0.52) /* the notch: closed at the shirt, open at the outside */,
      blade1 = p.z > 0 ? Math.min((outer(p.y) - x) * 0.8, inn, p.y + 3.84, -seam - open) : -9,
      up = p.y > -2.3 ? Math.min(neckD(p) + 0.012, 0.2 + 0.05 * smooth(0.2, 0.6, p.z) - neckD(p), inn, seam - open) : -9;
    return Math.max(blade1, up);
  };
  add(
    skinOf(COAT, {
      box: [
        [-1.1, -4.0, -1.1],
        [1.1, -1.15, 1.45],
      ],
      cell: 0.028,
      off: off + 0.035,
      cut: lapel,
      lip: 0.045,
      bump: (x, y, z) =>
        flare(x, y, z) +
        0.02 * smooth(0.1, 0.5, Math.abs(x)) -
        0.04 * smooth(-3.58, -3.82, y) /* towards the button it sinks into the jacket: cut off there it stood out like a slab */,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.75, z + 0.25) * 0.6 + 0.4 * COAT(x, y, z),
      paint: (p) => ({ aux: [lapel(p), Math.abs(p.x - spine(p.y)), 0, 0] }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const e = aux.x,
          rim = over(float(0.016).sub(e)),
          shine = over(float(0.035).sub(abs(aux.y.sub(P.y.add(3.9).mul(0.3)).sub(0.03))))
            .mul(step(P.y, -2.1))
            .mul(front(P));
        const c = dye(SATIN, RED, rim);
        return {
          base: mix(c.base, col('#6a6678'), shine.mul(0.6)),
          shade: mix(c.shade, col('#2d2a37'), shine.mul(0.6)),
          ink: line(e.sub(0.045), 0.003).mul(0.5),
        };
      },
      { one: true },
    ),
    { ink: DARK },
  );

  // the button and the red cloth in the pocket (a star with a chain on the lapel lay half under her long locks and is gone)
  const on = (x, y, o) => {
    const X = spine(y) + x,
      f = (z) => JACKET(X, y, z) - off - flare(x, y, 1) - o;
    let a = 1.6;
    while (a > -0.5 && f(a) > 0) a -= 0.01;
    const p = V(X, y, a);
    return { p, n: slope(JACKET, p).normalize() };
  }; /* looked for straight from the front: along the slope a button at her waist was drawn up to her chest */
  {
    const b = on(0.0, -3.93, 0.03);
    add(
      sheet(10, 30, (v, u) => {
        const t = v * Math.PI,
          a = u * TAU,
          X = V(1, 0, 0),
          Y = V().crossVectors(b.n, X);
        return b.p
          .clone()
          .addScaledVector(X, 0.062 * Math.sin(t) ** 0.6 * Math.cos(a))
          .addScaledVector(Y, 0.062 * Math.sin(t) ** 0.6 * Math.sin(a))
          .addScaledVector(b.n, 0.024 * Math.cos(t));
      }),
      gold(),
      G,
    );
    const fold1 = (x0, x1, h, tilt) => {
      const P1 = [on(x0, -2.91, 0.02), on(x1, -2.89, 0.02), on((x0 + x1) / 2 + tilt, -2.89 + h, 0.02)];
      return panel(
        (u, v) => {
          const l = P1[0].p.clone().lerp(P1[1].p, u);
          return P1[2].p.clone().lerp(l, clamp(v + 0.02));
        },
        { rows: 10, cols: 10, thick: 0.016, out: () => P1[0].n },
      );
    };
    add([fold1(0.62, 0.77, 0.15, 0.0), fold1(0.71, 0.86, 0.13, 0.02)], stuff(null, plain(...RED), { one: true }), { ink: '#2a050b', k: 0.6 });
  }

  // ---- sleeves: straight, set in at a firm shoulder, long to the wrist; a hand's breadth of white cuff with a star comes out
  for (const s of S) {
    toon.mode(s < 0 ? 'shoulder' : 'body');
    const A = (x, y, z) => part.arm(s, x, y, z),
      F = LIMB[s].fore,
      U = LIMB[s].upper,
      Q1 = V(),
      SLEEVE = (x, y, z) => {
        const k = smooth(0.2, 0.42, alongArm(s, Q1.set(x, y, z)));
        return k <= 0 ? COAT(x, y, z) : k >= 1 ? A(x, y, z) : lerp(COAT(x, y, z), A(x, y, z), k);
      },
      end = (p) => (1.86 - alongArm(s, p)) * F.l,
      bend = (p) => {
        const t = alongArm(s, p),
          g = round(s, t < 1 ? 0 : 1, p);
        return [bell(t, 1.0, 0.17), fold(t * 19 + 1.4 * Math.sin(g + s) + 0.6 * Math.sin(g * 2 + 1))];
      };
    add(
      skinOf(SLEEVE, {
        box: armBox(s, -5.6, -1.3),
        cell: 0.036,
        off: off + 0.012,
        lip: 0.05,
        calm: (x, y, z) => SLEEVE(x, y, z),
        cut: (p) => Math.min((p.x * s > 0 ? 1 : -1) * 9, Math.max(arm(p) + 0.01, (alongArm(s, p) - 0.42) * 1.4), end(p)),
        bump: (x, y, z) => {
          const p = V(x, y, z),
            t = alongArm(s, p),
            [m, f] = bend(p);
          return (
            smooth(-0.02, 0.1, arm(p)) *
            (0.034 * bell(t, 0.06, 0.12) - 0.028 * smooth(0.3, 1.1, t) + 0.05 * smooth(1.35, 1.9, t) - 0.014 * m * (1 - f))
          );
        },
        paint: (p) => {
          const [m, f] = bend(p);
          return { aux: [end(p), round(s, alongArm(s, p) < 1 ? 0 : 1, p), alongArm(s, p), held(s, p)], free: m * (1 - f) * 0.9 };
        },
      }),
      stuff(
        null,
        ({ aux, P }) => {
          const rim = over(float(0.02).sub(aux.x)),
            about = (b, fr) => {
              const o = P.sub(vec3(...b.A.toArray()));
              return vec2(dot(o, vec3(...fr.m.toArray())), dot(o, vec3(...fr.n.toArray())));
            },
            q = mix(about(U, FR[s][0]), about(F, FR[s][1]), smoothstep(0.85, 1.15, aux.z)),
            n = 16,
            stripe = line(
              fract(atan(q.x, q.y).mul(n / TAU))
                .sub(0.5)
                .mul(length(q).mul(TAU / n)),
              0.0032,
            )
              .mul(0.2)
              .mul(smoothstep(0.12, 0.3, aux.z)) /* the stripes of the jacket run down the sleeve too */,
            c = dye(WOOL, RED, rim.mul(0.9));
          return {
            base: mix(c.base, col('#77738a'), stripe),
            shade: mix(c.shade, col('#4a475a'), stripe),
            ink: line(aux.x.sub(0.062), 0.0035).mul(0.55),
          };
        },
        { one: true },
      ),
      { ink: DARK },
    );
    toon.mode(s < 0 ? 'arm' : 'body');
    const cuff = (p) => {
        const t = reach(F, p);
        return Math.min(t - 0.8, 0.985 - t) * F.l;
      },
      fr = FR[s][1],
      side = (t, a, o) => {
        const n = fr.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.m, Math.sin(a));
        return { p: onto(A, F.A.clone().addScaledVector(F.d, t).addScaledVector(n, 0.3), o, 7), n };
      };
    add(
      skinOf(A, { box: armBox(s, -6.0, -4.9), cell: 0.03, off: 0.062, cut: cuff, lip: 0.05, calm: A, paint: (p) => ({ aux: [cuff(p), 0, 0, 0] }) }),
      stuff(null, ({ aux }) => ({ ...dye(WHITE, WHITE, 0), ink: line(aux.x.sub(0.035), 0.0035).mul(0.5) }), { one: true, soft: true }),
      { ink: PALE },
    );
    {
      const out = s * 1.35,
        c = side(0.925, out, 0.085);
      add(starShape(c.p, c.n, 0.052, { up: fr.d.clone().negate(), h: 0.25 }), gold(), { ...G, k: 0.35 });
      add(
        [0, 1, 2].map((i) => {
          const b = side(1.7 - 1 + 0.045 * i, s * 2.2, 0.125),
            X = V().crossVectors(b.n, fr.d);
          return sheet(8, 16, (v, u) => {
            const t = v * Math.PI,
              a = u * TAU;
            return b.p
              .clone()
              .addScaledVector(X, 0.022 * Math.sin(t) * Math.cos(a))
              .addScaledVector(fr.d, 0.022 * Math.sin(t) * Math.sin(a))
              .addScaledVector(b.n, 0.014 * Math.cos(t));
          });
        }),
        gold(),
        { ...G, k: 0.3 },
      );
    }
  }
  toon.mode('body');

  // ---- the pencil skirt: close over the hips, drawn together towards the knee, with a slit over her left leg. Cloth spans from leg to leg: a round bar between the two thighs at every height
  const slitX = (y) => 0.3 + 0.0 * y,
    slit = (p) => (p.z > 0 && p.y < -6.5 ? Math.abs(p.x - slitX(p.y)) - 0.13 * ((-6.62 - p.y) / 1.1) : 9),
    skirt = (p) => Math.min(TOP - p.y, soft3(p.y - LOW, slit(p), 0.12));
  add(
    skinOf(TUBE, {
      box: [
        [-1.75, -7.9, -1.55],
        [1.65, -3.85, 1.2],
      ],
      cell: 0.042,
      off: 0.035,
      cut: skirt,
      lip: 0.045,
      calm: (x, y, z) => hyp((x - spine(y)) * 0.72, z + 0.12) * 0.75 + 0.25 * TUBE(x, y, z),
      paint: (p) => ({ aux: [Math.min(p.y - LOW, slit(p)), p.x - spine(p.y), 0, 0] }),
    }),
    stuff(
      null,
      ({ aux, P }) => {
        const rim = over(float(0.02).sub(aux.x)),
          f = step(0, P.z);
        return {
          ...dye(SKIRT, RED, rim.mul(0.9)),
          ink: max(line(aux.x.sub(0.062), 0.0035).mul(0.55), line(aux.y, 0.006).mul(f.oneMinus())),
          dark: all(P, [
            [0.85, -5.62, 0.25, -5.78, 0.03, 0.03],
            [-0.9, -5.6, -0.3, -5.8, 0.03, -0.03],
            [0.7, -6.05, 0.3, -6.15, 0.022, 0.02],
            [-0.78, -6.1, -0.35, -6.22, 0.022, -0.02],
          ]).mul(f),
        };
      },
      { one: true },
    ),
    { ink: DARK },
  );
  // the nets of skirt and wide sleeve: she has neither, so they hang unseen, a little outside of her
  {
    const yB = -5.4,
      R = Array.from({ length: NETS.tail.cols + 1 }, (_, i) => {
        const p = ring(HIPS, (i / NETS.tail.cols) * TAU, yB, 0.07);
        return hyp(p.x - spine(yB), p.z + 0.08);
      });
    cloth.hang('tail', (i, y) => {
      const a = (i / NETS.tail.cols) * TAU,
        r = R[Math.round(i) % NETS.tail.cols] + 0.3 + 0.1 * Math.max(0, yB - y);
      return V(spine(Math.max(y, yB)) + r * Math.sin(a), y, -0.08 + r * Math.cos(a));
    });
  }
  cloth.hang('cuff', (i, v) =>
    LIMB[1].fore.A.clone()
      .addScaledVector(LIMB[1].fore.d, 0.2 + 0.8 * v)
      .add(V(0.3 * Math.sin((i / NETS.cuff.cols) * TAU), 0, 0.3 * Math.cos((i / NETS.cuff.cols) * TAU))),
  );

  // ---- stockings: thin black ones, the skin shows through where they lie flat to the eye; a seam runs down behind
  const legWay = (s) =>
      [0, 2].map((i) =>
        curve([
          [J.hip[s].y, J.hip[s].getComponent(i) + (i ? 0.02 : 0)],
          [(J.hip[s].y + J.knee[s].y) / 2, (J.hip[s].getComponent(i) + J.knee[s].getComponent(i)) / 2 + (i ? 0.12 : s * 0.06)],
          [J.knee[s].y, J.knee[s].getComponent(i)],
          [(J.knee[s].y + J.ankle[s].y) / 2, (J.knee[s].getComponent(i) + J.ankle[s].getComponent(i)) / 2 - (i ? 0.1 : 0)],
          [J.ankle[s].y, J.ankle[s].getComponent(i)],
        ]),
      ),
    WAY = { 1: legWay(1), '-1': legWay(-1) };
  const SOLE = -12.5,
    TOE = { 1: V(0.4, 0, 0.92).normalize(), '-1': V(-0.2, 0, 0.98).normalize() },
    FOOT = 0.8,
    SLIMMER = 0.7; // how long and how broad the foot is
  const mn = (p, q, k) => {
    const h = Math.max(k - Math.abs(p - q), 0) / k;
    return Math.min(p, q) - h * h * k * 0.25;
  };
  for (const s of S) {
    // under: the arch, from the heel down to the ball, flat from there; HALF: half the breadth of the sole
    const under = curve([
        [-0.3, -11.78],
        [-0.04, -11.81],
        [0.12, -11.93],
        [0.3, -12.2],
        [0.44, -12.37],
        [0.58, -12.425],
        [0.95, -12.428],
        [1.3, -12.42],
      ]),
      HALF = curve([
        [-0.2, 0.04],
        [-0.16, 0.085],
        [-0.06, 0.12],
        [0.08, 0.115],
        [0.27, 0.115],
        [0.45, 0.178],
        [0.62, 0.194],
        [0.82, 0.172],
        [1.0, 0.122],
        [1.12, 0.07],
        [1.19, 0.018],
      ]),
      A = J.ankle[s],
      T = TOE[s],
      X = V(T.z, 0, -T.x);
    const foot = (x, y, z, k) => {
      const dx = x - A.x,
        dz = z - A.z,
        f = (dx * T.x + dz * T.z) / FOOT,
        a = (dx * X.x + dz * X.z) / SLIMMER,
        seg = (f0, y0, r0, f1, y1, r1, flat) => {
          const u = clamp(((f - f0) * (f1 - f0) + (y - y0) * (y1 - y0)) / ((f1 - f0) ** 2 + (y1 - y0) ** 2)),
            r = lerp(r0, r1, u);
          return hyp((f - lerp(f0, f1, u)) * FOOT, y - lerp(y0, y1, u), a * flat * SLIMMER * 1.12) - r;
        };
      return Math.max(
        mn(
          mn(seg(0.03, -11.52, 0.09, 0.47, -12.22, 0.116, 1.05), seg(0.47, -12.26, 0.136, 1.1, -12.36, 0.066, 1.02), 0.26 * k),
          seg(0.0, -11.52, 0.088, -0.03, -11.71, 0.096, 1.1),
          0.12 * k,
        ),
        under(f) - y,
      );
    };
    const f = (x, y, z) => {
        const a = part.leg(s, x, y, z) + 0.026 * smooth(-10.85, -11.4, y);
        return y > -10.95 ? a : mn(a, foot(x, y, z, 1), 0.06);
      },
      fwd = (p) => ((p.x - A.x) * T.x + (p.z - A.z) * T.z) / FOOT,
      bx = [Math.min(A.x, J.knee[s].x) - 0.72, Math.max(A.x, J.knee[s].x) + 0.88],
      calmLeg = (x, y, z) => {
        const k = smooth(-11.0, -11.5, y),
          h = hyp(x - WAY[s][0](Math.max(y, -11.4)), z - WAY[s][1](Math.max(y, -11.4))) - 0.17;
        return k ? lerp(h, mn(part.leg(s, x, y, z), foot(x, y, z, 2.2), 0.4), k) : h;
      };
    add(
      skinOf(f, {
        box: [
          [bx[0], -12.6, -1.0],
          [bx[1], -7.0, 1.45],
        ],
        cell: 0.04,
        off: 0.012,
        cut: (p) => -7.1 - p.y,
        lip: 0,
        calm: calmLeg,
        paint: (p) => ({
          aux: [
            Math.atan2((p.x - WAY[s][0](p.y)) * X.x + (p.z - WAY[s][1](p.y)) * X.z, (p.x - WAY[s][0](p.y)) * T.x + (p.z - WAY[s][1](p.y)) * T.z),
            0,
            0,
            0,
          ],
        }),
      }),
      stuff(null, ({ aux }) => {
        const flat = smoothstep(1.05, 0.1, abs(aux.x.sub(s * 0.12))),
          seam = line(abs(aux.x).sub(3.1416).mul(0.3), 0.009),
          c = dye(['#3a2d37', '#1c141c'], ['#86625f', '#4a343d'], flat.mul(0.55));
        return { base: mix(c.base, col('#1d151c'), seam), shade: mix(c.shade, col('#120c12'), seam) };
      }),
      { ink: '#120a10' },
    );
    // the shoe: a plain pointed pump, high at the heel, cut low over the toes
    const topline = curve([
        [-0.35, -11.33],
        [-0.2, -11.36],
        [-0.05, -11.7],
        [0.15, -12.02],
        [0.35, -12.2],
        [0.55, -12.235],
        [0.68, -12.12],
        [0.8, -11.8],
        [1.3, -11.5],
      ]),
      shoe = (p) => (topline(fwd(p)) - p.y) * 0.8;
    add(
      skinOf(f, {
        box: [
          [bx[0], -12.6, -1.0],
          [bx[1], -11.2, 1.45],
        ],
        cell: 0.028,
        off: 0.036,
        cut: shoe,
        lip: 0.03,
        calm: calmLeg,
        paint: (p) => ({ aux: [shoe(p), fwd(p), ((p.x - A.x) * X.x + (p.z - A.z) * X.z) / SLIMMER, 0] }),
      }),
      stuff(
        null,
        ({ aux }) => {
          const glint = max(
              over(float(0.02).sub(abs(aux.z.sub(s * 0.075))))
                .mul(smoothstep(0.62, 0.64, aux.y))
                .mul(step(aux.y, 0.98)),
              0,
            ),
            c = dye(PATENT, SATIN, glint);
          return { base: mix(c.base, col('#8d899c'), glint.mul(0.6)), shade: c.shade, ink: line(aux.x.sub(0.03), 0.003).mul(0.5) };
        },
        { one: true },
      ),
      { ink: DARK, k: 0.8 },
    );
    // the strap round the ankle, with a star outside
    {
      const at = (a, y, o) =>
          onto(f, V(A.x + T.x * Math.cos(a) * 0.3 + X.x * Math.sin(a) * 0.3, y, A.z + T.z * Math.cos(a) * 0.3 + X.z * Math.sin(a) * 0.3), o, 8),
        y = (a) => -11.3 - 0.05 * Math.cos(a);
      add(
        panel((u, v) => at(u * TAU, y(u * TAU) + (0.5 - v) * 0.062, 0.03), {
          rows: 4,
          cols: 60,
          thick: 0.02,
          out: (p) => V(p.x - A.x, 0, p.z - A.z),
          round: true,
        }),
        stuff(null, plain(...PATENT)),
        { ink: DARK, k: 0.6 },
      );
      const c = at(s * 1.2, y(1.2), 0.05);
      add(starShape(c, V(c.x - A.x, 0, c.z - A.z).normalize(), 0.055, { h: 0.25 }), gold(), { ...G, k: 0.35 });
    }
    // the red sole that follows the arch, and a thin high heel, drawn in below the seat
    const at = (d, a, y) => V(A.x + T.x * d * FOOT + X.x * a * SLIMMER, y, A.z + T.z * d * FOOT + X.z * a * SLIMMER),
      pw = (x, e) => Math.sign(x) * Math.abs(x) ** e;
    const low = (d) => lerp(under(d) - 0.03, SOLE + 0.075 * smooth(0.95, 1.25, d) ** 2, smooth(0.3, 0.5, d)),
      sole = sheet(64, 32, (v, u) => {
        const d = lerp(-0.195, 1.2, v),
          a = u * TAU,
          k = v === 0 || v === 1 ? 0 : 1,
          y = pw(Math.sin(a), 0.4) * 0.5 + 0.5,
          p = at(d, (HALF(d) + 0.026) * k * pw(Math.cos(a), 0.5), lerp(low(d), under(d) + 0.02, k ? y : 0.5));
        p.aux = [0, under(d) + 0.02 - p.y, d, 0];
        return p;
      });
    const heel = sheet(30, 32, (v, u) => {
      const a = u * TAU,
        h = clamp((v - 0.04) / 0.92),
        k = v === 0 || v === 1 ? 0 : 1,
        r = lerp(0.122, 0.028, smooth(0, 0.5, h) ** 0.7) + 0.012 * smooth(0.75, 1, h),
        c = pw(Math.cos(a), 0.85),
        p = at(
          lerp(-0.035, -0.1, smooth(0, 0.6, h)) + 0.045 * smooth(0.5, 1, h) + r * k * c,
          r * k * pw(Math.sin(a), 0.85),
          lerp(-11.79 - 0.09 * Math.max(0, c) * k, SOLE, h),
        );
      p.aux = [c, p.y - SOLE, 0, 0];
      return p;
    });
    add(sole, stuff(null, plain(...RED)), { ink: DARK, k: 0.6 });
    add(
      heel,
      stuff(null, ({ aux }) => dye(PATENT, RED, over(aux.x.sub(0.35)))),
      { ink: DARK, k: 0.6 },
    );
  }

  // ---- hands: bare and slim, dark red nails; a dark ring with a red stone on the right one
  for (const s of S) {
    const H = HAND[s],
      { W, F, IN, Z, pt, palm, fingers, palmOf, whole, grown } = H;
    toon.mode(s > 0 ? 'left' : 'hand');
    const boxOf = (B, m) => {
        const lo = V(9, 9, 9),
          hi = V(-9, -9, -9);
        for (const { a, b } of B)
          for (const q of [a, b]) {
            lo.min(q);
            hi.max(q);
          }
        return [lo.addScalar(-m).toArray(), hi.addScalar(m).toArray()];
      },
      axis = H.bone(pt(-0.2, 0, -0.02), pt(0.95, 0, 0.12), 0, 0),
      calm = (x, y, z) => 0.34 * whole(x, y, z) + 0.66 * H.far(axis, x, y, z),
      start = (p) => V().subVectors(p, W).dot(F) + 0.045;
    add(
      skinOf(palmOf, { box: boxOf(palm, 0.14), cell: 0.02, calm, cut: start, lip: 0, paint: () => ({ aux: [0, -1, 0, 0], net: [-1, 0] }) }),
      toon.hand(),
      { ink: '#8d5a52', k: 0.55 },
    );
    add(
      fingers.map((f, i) =>
        skinOf(grown[i], {
          box: boxOf(f.bones, 0.08),
          cell: 0.0115,
          calm,
          cut: start,
          lip: 0,
          paint: (p) => {
            const tip = f.bones[f.bones.length - 1],
              n = f.bones[f.bones.length - 2].w.clone().add(tip.w).normalize(),
              back = IN.clone().negate();
            if (f.thumb) back.lerp(Z, 0.75);
            back.addScaledVector(n, -back.dot(n)).normalize();
            const v = V().subVectors(p, tip.b),
              u = v.dot(n),
              side = v.dot(V().crossVectors(n, back)),
              up = v.dot(back),
              k = f.thumb ? 1.12 : 1;
            return {
              aux: [0, Math.min(1 - hyp((u + 0.022) / (0.044 * k), side / (0.0215 * k)), up * 40), smooth(-0.17, 0.02, u), 0],
              net: [i, H.joint(f, p)],
            };
          },
        }),
      ),
      toon.hand(),
      { ink: '#8d5a52', k: 0.55 },
    );
    {
      const f = fingers[1],
        B = f.bones[2],
        u = B.w.clone().normalize(),
        x1 = IN.clone().negate().addScaledVector(u, IN.dot(u)).normalize(),
        x2 = V().crossVectors(u, x1),
        c = B.a.clone().addScaledVector(B.w, 0.5),
        r = B.r0 + 0.0015;
      add(
        cord(
          (t) =>
            c
              .clone()
              .addScaledVector(x1, r * Math.cos(t * TAU))
              .addScaledVector(x2, r * Math.sin(t * TAU)),
          0.0085,
          { loop: true, rows: 40, net: () => [1, 0.5] },
        ),
        gold(),
        { ...G, k: 0.35 },
      );
    }
    toon.mode('body');
  }
  return parts;
}
