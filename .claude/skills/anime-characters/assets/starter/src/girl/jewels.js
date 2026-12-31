// What she wears on her head beside the pin: two pairs of earrings to choose from, and the halo. All of it is built here and painted by toon.js.
import * as THREE from 'three/webgpu';
import { TAU, V, clamp, cord, lerp, merge, sheet, smooth } from './build.js';
import { cloverShape } from './clover/leaf.js';
import { DROP } from './drops.js';
import { earAt } from './head.js';
import { MORE, SEATS } from './halos.js';
import { CLAUDE, TUCKED, VESPER } from './who.js';
import { starShape } from './vesper/star.js';
import { burstShape, mascotHalo } from './claude/mascot.js';

const INK = '#4a3120';

// ---- the earrings. chain: a hoop through the lobe, four links that stand crosswise by turns, a crescent with her clover in it. card: a tall plate with her own picture on it, on two links.
export function earrings(toon, add) {
  const hook = DROP.hook,
    END = -DROP.top - DROP.seg; /* where the chain ends and the pendant begins to swing by itself */
  toon.mode('ring');
  const { leaf, ink } = toon.clover();
  const frames = [1, -1].map((s) => {
    const H = V(hook.x * s, hook.y, hook.z),
      F = V(s * 0.9, 0, 0.72).normalize() /* they look half to the side: lying on her hair, they lie flat */,
      R = V(F.z, 0, -F.x),
      at = (x, y, z = 0) =>
        H.clone()
          .add(V(0, y, 0))
          .addScaledVector(R, x)
          .addScaledVector(F, z);
    const hoop = (y, w, h, r, across) =>
        cord(
          (t) => {
            const a = t * TAU,
              q = Math.sin(a) * w;
            return across ? at(0, y + Math.cos(a) * h, q) : at(q, y + Math.cos(a) * h);
          },
          r,
          { loop: true, rows: 20 },
        ),
      bead = (x, y, r, long = 1) =>
        sheet(8, 12, (v, u) => {
          const t = v * Math.PI,
            a = u * TAU;
          return at(x + r * Math.sin(t) * Math.cos(a), y + r * long * Math.cos(t), r * Math.sin(t) * Math.sin(a));
        });
    // the ring goes through the lobe: its upper bow is in the flesh, one half comes out in front, the other behind it, and a small bead sits where it goes in
    const N = earAt(...DROP.lobe, 1)
      .sub(earAt(...DROP.lobe, 0))
      .multiplyScalar(1);
    N.x *= s;
    const hang = V(0, -1, 0)
        .addScaledVector(N, N.y / N.lengthSq())
        .normalize(),
      ring = merge([
        cord(
          (t) => {
            const a = t * TAU;
            return H.clone()
              .addScaledVector(hang, 0.026 - Math.cos(a) * 0.036)
              .addScaledVector(N, Math.sin(a) * 0.05);
          },
          0.0074,
          { loop: true, rows: 40 },
        ),
        sheet(8, 12, (v, u) => {
          const t = v * Math.PI,
            a = u * TAU,
            r = 0.0125;
          return H.clone()
            .addScaledVector(N, 0.0335)
            .add(V(r * Math.sin(t) * Math.cos(a), r * Math.cos(t), r * Math.sin(t) * Math.sin(a)));
        }),
      ]);
    return { s, F, at, hoop, bead, ring };
  });
  const chain = () => {
    const leaves = [],
      golden = [],
      setting = [],
      red = [];
    for (const { F, at, hoop, bead, ring } of frames) {
      golden.push(ring, bead(0, -0.052, 0.015));
      for (let k = 0; k < (TUCKED ? 7 : 4); k++) golden.push(hoop(-0.083 - k * 0.0335, 0.012, 0.0215, 0.0048, k % 2 === 1));
      const y = END - 0.004,
        c = y - 0.118,
        r = 0.106;
      golden.push(
        bead(0, y, 0.012),
        cord(
          (t) => {
            const a = lerp(-2.3, 2.3, t);
            return at(Math.sin(a) * r, c - Math.cos(a) * r);
          },
          (v) => 0.003 + 0.0095 * Math.sin(Math.PI * v) ** 0.8,
          { rows: 44 },
        ),
        cord((t) => at(0, y - (TUCKED ? 0.118 : 0.09) * t, TUCKED ? -0.006 : -0.004), 0.005, { rows: 6 }),
        bead(0, c - r - 0.034, 0.0115, 1.9),
      );
      if (VESPER) {
        /* her red star before a gold one, a smaller one hangs from the crescent */ red.push(
          starShape(at(0, c, 0.012), F, 0.108, { h: 0.3, waist: 0.24 }),
          starShape(at(0, c - r - 0.1, 0), F, 0.05, { h: 0.34, waist: 0.24 }),
        );
        golden.push(
          starShape(at(0, -0.15, 0.012), F, 0.056, { h: 0.34, waist: 0.26 }) /* where the chain comes out of her hair a small star holds it */,
          starShape(at(0, c, -0.004), F, 0.138, { h: 0.12, waist: 0.27 }),
        );
        continue;
      }
      if (CLAUDE) {
        /* it turns on the pin behind it (toon.js, hung) */ golden.push(burstShape(at(0, c, 0.004), F, 0.084, { h: 0.2, thin: 0.1 }));
        continue;
      }
      const g = cloverShape(at(0, c, 0.004), F, { size: 0.082, up: V(0, 1, 0), stem: false, line: 0.75, loose: 0.2 });
      leaves.push(g.leaves);
      golden.push(g.bead);
      setting.push(cloverShape(at(0, c, -0.006), F, { size: 0.094, up: V(0, 1, 0), stem: false, fine: 0.7, loose: 0.2 }).leaves);
    }
    return [
      ...(TUCKED ? [] : [add(merge(setting), toon.gold(), { ink: INK, k: 0.45 }), add(merge(leaves), leaf, { ink })]),
      ...(red.length ? [add(merge(red), toon.ruby(), { ink: '#2c0410', k: 0.5 })] : []),
      add(merge(golden), toon.gold(), { ink: INK, k: 0.45 }),
    ];
  };
  const card = () => {
    const plates = [],
      golden = [],
      W = CARD.wide / 2,
      HI = CARD.high / 2,
      D = 0.007,
      power = (x) => Math.sign(x) * Math.abs(x) ** 0.24,
      CUT = [
        [W - 0.024, HI],
        [W, HI - 0.024],
        [W, 0.024 - HI],
        [W - 0.024, -HI],
        [0.024 - W, -HI],
        [-W, 0.024 - HI],
        [-W, HI - 0.024],
        [0.024 - W, HI],
      ],
      edge = TUCKED
        ? (u, k = 1) => {
            /* a tag with its corners cut off */ const i = (((u % 1) + 1) % 1) * 8,
              [a, b] = [CUT[Math.floor(i) % 8], CUT[(Math.floor(i) + 1) % 8]],
              f = i % 1;
            return [lerp(a[0], b[0], f) * k, lerp(a[1], b[1], f) * (1 - ((1 - k) * W) / HI)];
          }
        : (u, k = 1) => {
            const a = u * TAU;
            return [power(Math.cos(a)) * (W - (1 - k) * W), power(Math.sin(a)) * (HI - (1 - k) * W)];
          };
    for (const { F, at, hoop, bead, ring } of frames) {
      const top = END - 0.028,
        mid = top - HI;
      golden.push(
        ring,
        bead(0, -0.052, 0.015),
        ...Array.from({ length: TUCKED ? 5 : 3 }, (_, k) => hoop(-0.087 - k * (TUCKED ? 0.0435 : 0.0415), 0.0135, 0.025, 0.0052, k % 2 === 1)),
        bead(0, END - 0.002, 0.014),
      );
      const K = [
        [0, 1],
        [0.93, 1],
        [0.98, 0.85],
        [1, 0.4],
        [1, -0.4],
        [0.98, -0.85],
        [0.93, -1],
        [0, -1],
      ];
      plates.push(
        sheet(K.length - 1, 64, (v, u) => {
          const [k, z] = K[Math.round(v * (K.length - 1))],
            [x, y] = k ? edge(u, k) : [0, 0],
            p = at(x, mid + y, z * D);
          p.aux = [x / CARD.wide + 0.5, y / CARD.high + 0.5, z, 0];
          return p;
        }),
      );
      golden.push(
        cord(
          (t) => {
            const [x, y] = edge(t);
            return at(x, mid + y);
          },
          0.0088,
          { loop: true, rows: 64 },
        ),
        VESPER
          ? starShape(at(0, top - 0.014, 0.0135), F, 0.042, { h: 0.24 })
          : CLAUDE
            ? burstShape(at(0, top - 0.014, 0.0135) /* all of it under the joint of the chain, or it is bent there */, F, 0.038, {
                h: 0.22,
                thin: 0.12,
              })
            : sheet(8, 14, (v, u) => {
                const t = v * Math.PI,
                  a = u * TAU;
                return at(0.034 * Math.sin(t) * Math.cos(a), top + 0.004 + 0.017 * Math.cos(t), 0.015 * Math.sin(t) * Math.sin(a));
              }) /* the clasp that holds it */,
        ...(VESPER
          ? [hoop(mid - HI - 0.026, 0.011, 0.02, 0.0045, true), starShape(at(0, mid - HI - 0.085, 0), F, 0.044, { h: 0.24 })]
          : CLAUDE
            ? [hoop(mid - HI - 0.026, 0.011, 0.02, 0.0045, true), burstShape(at(0, mid - HI - 0.078, 0), F, 0.04, { h: 0.24, thin: 0.12 })]
            : [bead(0, mid - HI - 0.02, 0.0105, 1.7)]),
      );
    }
    return [add(merge(plates), toon.card(CLAUDE ? {} : cardArt()), { ink: INK, k: 0.5 }), add(merge(golden), toon.gold(), { ink: INK, k: 0.45 })];
  };
  const made = VESPER ? { chain: chain() } : { chain: chain(), card: card() };
  toon.mode('head');
  return made;
}

// ---- the picture on the card: her clover before a thin gold ring with rays, its stalk runs down into waves of leaves. What stands still is drawn once here; the clover is a picture of its own, and waves, stars and borders are reckoned in toon.js (card), because they move
export const CARD = { wide: 0.2, high: 0.44 };
function cardArt() {
  const w = 512,
    h = Math.round((w * CARD.high) / CARD.wide),
    cv = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    g = cv.getContext('2d'),
    G = '#d9a94e',
    G2 = '#e6c06c',
    INKY = '#0e4a42',
    cx = w / 2,
    cy = h * 0.36,
    R = 196;
  const ground = g.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, '#fbf6e8');
  ground.addColorStop(0.55, '#f4efdc');
  ground.addColorStop(1, '#d9ecd6');
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  // rays: long and short by turns, they start off the ring
  g.fillStyle = G2;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * TAU,
      r0 = R + 14,
      r1 = k % 2 ? 244 : k % 4 ? 276 : 312,
      b = 0.022;
    g.beginPath();
    g.moveTo(cx + Math.cos(a - b) * r0, cy + Math.sin(a - b) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.lineTo(cx + Math.cos(a + b) * r0, cy + Math.sin(a + b) * r0);
    g.fill();
  }
  g.strokeStyle = G;
  g.lineWidth = 11;
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.fillStyle = '#0f5a4b';
  g.fill();
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, R - 16, 0, TAU);
  g.stroke(); // a deep green sun, her clover stands bright before it
  // the stalk swings down through the picture and carries small leaves
  const stalk = (t) => [cx + Math.sin(t * 4.6) * 62 * t, cy + R + t * h * 0.24],
    leaf = (x, y, a, s, c1, c2) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      for (const [d, c] of [
        [1, c1],
        [-1, c2],
      ]) {
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(d * s * 0.52, -s * 0.5, 0, -s);
        g.fillStyle = c;
        g.fill();
      }
      g.restore();
    };
  g.lineCap = 'round';
  for (const [c, lw] of [
    [INKY, 18],
    ['#2f8f6c', 10],
  ]) {
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const [x, y] = stalk(i / 40);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  for (const [t, d] of [
    [0.5, 1],
    [0.62, -1],
    [0.75, 1],
  ]) {
    const [x, y] = stalk(t);
    leaf(x, y, d * 1.05, 78, '#4fb886', '#1d7f63');
  }
  // her clover, on its own sheet
  const flower = Object.assign(document.createElement('canvas'), { width: 400, height: 400 });
  {
    const g = flower.getContext('2d'),
      cx = 200,
      cy = 200;
    for (let k = 0; k < 4; k++) {
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.PI / 4 + (k * Math.PI) / 2);
      const L = 178,
        heart = (s) => {
          g.beginPath();
          g.moveTo(0, -8);
          g.bezierCurveTo(-L * 0.3 * s, -L * 0.3, -L * 0.62 * s, -L * 0.48, -L * 0.53 * s, -L * 0.8);
          g.bezierCurveTo(-L * 0.46 * s, -L * 1.04, -L * 0.1 * s, -L * 1.02, 0, -L * 0.74);
          g.bezierCurveTo(L * 0.1 * s, -L * 1.02, L * 0.46 * s, -L * 1.04, L * 0.53 * s, -L * 0.8);
          g.bezierCurveTo(L * 0.62 * s, -L * 0.48, L * 0.3 * s, -L * 0.3, 0, -8);
          g.closePath();
        };
      heart(1);
      g.lineWidth = 13;
      g.lineJoin = 'round';
      g.strokeStyle = INKY;
      g.stroke();
      g.fillStyle = '#7fdca0';
      g.fill();
      g.save();
      heart(1);
      g.clip();
      g.fillStyle = '#3fae80';
      g.fillRect(0, -L * 1.3, L, L * 1.4);
      g.strokeStyle = '#d9fbd0';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(-L * 0.5, -L * 0.42);
      g.quadraticCurveTo(0, -L * 0.98, L * 0.5, -L * 0.42);
      g.stroke();
      g.strokeStyle = '#1f7f63';
      g.lineWidth = 3;
      for (let i = 1; i < 5; i++)
        for (const d of [-1, 1]) {
          g.beginPath();
          g.moveTo(0, -L * 0.14 * i);
          g.lineTo(d * L * 0.5, -L * (0.14 * i + 0.34));
          g.stroke();
        }
      g.restore();
      g.strokeStyle = '#d8f7c8';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, -12);
      g.lineTo(0, -L * 0.8);
      g.stroke();
      g.restore();
    }
    g.fillStyle = G;
    g.beginPath();
    g.arc(cx, cy, 17, 0, TAU);
    g.fill();
    g.fillStyle = '#fff3c0';
    g.beginPath();
    g.arc(cx - 4, cy - 5, 7, 0, TAU);
    g.fill();
  }
  return { base: picture(cv), flower: picture(flower) };
}
function picture(cv) {
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return map;
}

// ---- the halo: a broad gold ring that floats over her crown, engraved and set with stones, a fine second ring inside it that turns the other way, eight clovers on it with small leaves between them, and drops of light that hang from it.
// Its clovers open and close one after the other round the ring, leaf by leaf (toon.js, halo): folded they are buds.
// seat: the place on the ring a leaf is hinged at, and which clover it belongs to, with its turn behind the point (-1: does not fold; -2: belongs to the inner ring)
export const HALO = { at: V(0, 1.52, -0.12), r: 0.76, lean: 0.34 };
const MANY = 8;
// where a kind of halo has its middle, which way is up for it, how far its clovers turn that way
export const seatOf = (kind) => ({ at: HALO.at, up: V(0, Math.cos(HALO.lean), Math.sin(HALO.lean)), face: 0.55, ...SEATS[kind] });
export function halo(toon, add, kind = 'garland') {
  toon.mode('halo');
  if (kind === 'mascot') {
    const list = [mascotHalo(toon, add)];
    toon.mode('head');
    return list;
  }
  const { at: MID, up: Y, face } = seatOf(kind),
    { leaf, ink } = toon.clover(),
    X = V(1, 0, 0),
    Z = V().crossVectors(X, Y),
    on = (a, r = HALO.r, y = 0) =>
      MID.clone()
        .addScaledVector(X, Math.sin(a) * r)
        .addScaledVector(Z, Math.cos(a) * r)
        .addScaledVector(Y, y);
  const seated = (g, c, w) => {
      const n = g.attributes.position.count,
        s = new Float32Array(n * 4),
        own = typeof w === 'function' ? w : () => w;
      for (let i = 0; i < n; i++) s.set([c.x, c.y, c.z, own(g, i)], i * 4);
      g.setAttribute('seat', new THREE.BufferAttribute(s, 4));
      return g;
    },
    leaves = [],
    golden = [],
    stones = [],
    M = MID;
  const ball = (c, r, long = 1) =>
    sheet(8, 12, (v, u) => {
      const t = v * Math.PI,
        a = u * TAU;
      return c
        .clone()
        .addScaledVector(X, r * Math.sin(t) * Math.cos(a))
        .addScaledVector(Z, r * Math.sin(t) * Math.sin(a))
        .addScaledVector(Y, r * long * Math.cos(t));
    });
  const done = () => {
    const list = [
      [leaves, () => leaf, { ink }],
      [golden, () => toon.gold(), { ink: INK, k: 0.5 }],
      [stones, () => toon.gem(), { ink: '#0c3a34', k: 0.5 }],
    ]
      .filter(([l]) => l.length)
      .map(([l, mat, o]) => add(merge(l), mat(), o));
    toon.mode('head');
    return list;
  };
  if (kind !== 'garland') {
    // a clover that opens and closes in its turn (k, 0 to 7), a small leaf that grows along the ring, a drop on a link
    const bloom = (k, c, size) => {
      const off = c.clone().sub(M),
        n = off.divideScalar(Math.max(off.length(), 1e-3)).addScaledVector(Y, face).normalize(),
        g = cloverShape(c, n, { size, up: Math.abs(n.dot(Y)) > 0.93 ? Z.clone().negate() : Y, stem: false, line: 0.75, loose: 0 });
      leaves.push(seated(g.leaves, c, (q, i) => k + (Math.round(q.attributes.aux.getZ(i)) % 4) * 0.2 + 0.01));
      golden.push(seated(g.bead, c, -1));
    };
    const twig = (e, along, a, size, k) => {
      for (const d of [-1, 1]) {
        const out = e.clone().sub(M).normalize(),
          dir = along
            .clone()
            .normalize()
            .addScaledVector(out, d * 0.6)
            .addScaledVector(Y, 0.35)
            .normalize(),
          up = Y.clone().addScaledVector(dir, -dir.dot(Y)).normalize(),
          side = V().crossVectors(dir, up);
        leaves.push(
          seated(
            sheet(8, 20, (v, u) => {
              const t = u * TAU,
                hx = Math.sin(t),
                hy = 0.5 - 0.5 * Math.cos(t),
                top = v < 0.6,
                r = top ? v / 0.6 : (1 - v) / 0.4,
                x = hx * r * 0.29 * (1 - 0.45 * hy),
                y = lerp(0.5, hy, r),
                p = e
                  .clone()
                  .addScaledVector(dir, y * size)
                  .addScaledVector(side, x * size)
                  .addScaledVector(up, size * (0.18 * Math.abs(x) + 0.12 * y * y + (top ? 0.05 : -0.02) * Math.sqrt(Math.max(0, 1 - r * r))));
              p.aux = [hx * r, y, k % 4, r];
              p.ink = 0.55;
              return p;
            }),
            e,
            k + 0.4 + d * 0.1,
          ),
        );
      }
    };
    const drop = (a, r) => {
      const h = (y) => on(a, r, y);
      golden.push(
        seated(
          cord((t) => h(-0.03 - 0.05 * t), 0.0036, { rows: 6, cols: 6 }),
          M,
          -1,
        ),
        seated(ball(h(-0.085), 0.0095), M, -1),
      );
      stones.push(
        seated(
          sheet(14, 14, (v, u) => {
            const t = v * Math.PI,
              q = u * TAU,
              w = 0.0215 * Math.sin(t) * (1 - 0.42 * Math.cos(t));
            return h(-0.133 + 0.044 * Math.cos(t))
              .addScaledVector(X, w * Math.sin(q))
              .addScaledVector(Z, w * Math.cos(q));
          }),
          M,
          -1,
        ),
      );
    };
    MORE[kind]({ on, X, Y, Z, M, seated, ball, bloom, twig, drop, leaves, golden, stones });
    return done();
  }
  // the ring: a flat band with a raised edge above and below; engraved, the edge runs in small waves
  const BAND = [
    [-0.043, 0],
    [-0.047, 0.01],
    [-0.04, 0.019],
    [-0.03, 0.013],
    [0.03, 0.013],
    [0.04, 0.019],
    [0.047, 0.01],
    [0.043, 0],
    [0.04, -0.012],
    [-0.04, -0.012],
  ];
  golden.push(
    seated(
      sheet(MANY * 40, BAND.length * 2, (v, u) => {
        const a = v * TAU,
          i = u * BAND.length,
          q = BAND[Math.floor(i) % BAND.length],
          n = BAND[(Math.floor(i) + 1) % BAND.length],
          f = i % 1,
          y = lerp(q[0], n[0], f),
          o = lerp(q[1], n[1], f),
          wave = 1 + 0.16 * Math.sin(a * MANY * 5);
        return on(a, HALO.r + o * 1.15, y * wave * 1.12);
      }),
      M,
      -1,
    ),
  );
  // two threads that wind round each other just outside it, and the fine ring inside
  for (const d of [0, Math.PI])
    golden.push(
      seated(
        cord((t) => on(t * TAU, HALO.r + 0.05 + 0.016 * Math.sin(t * TAU * MANY + d), 0.03 * Math.cos(t * TAU * MANY + d)), 0.0074, {
          loop: true,
          rows: 280,
          cols: 6,
        }),
        M,
        -1,
      ),
    );
  golden.push(
    seated(
      cord((t) => on(t * TAU, HALO.r - 0.11), 0.0105, { loop: true, rows: 160 }),
      M,
      -2,
    ),
  );
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU,
      big = k % 3 === 0;
    (big ? stones : golden).push(seated(ball(on(a, HALO.r - 0.11), big ? 0.026 : 0.0155, big ? 1.35 : 1), M, -2));
    if (big)
      golden.push(
        seated(
          cord((t) => on(a, HALO.r - 0.11 + Math.sin(t * TAU) * 0.029, Math.cos(t * TAU) * 0.037), 0.0055, { loop: true, rows: 18, cols: 6 }),
          M,
          -2,
        ),
      );
  }
  for (let k = 0; k < MANY; k++) {
    const a = (k / MANY) * TAU,
      c = on(a, HALO.r + 0.082),
      n = c.clone().sub(M).normalize().addScaledVector(Y, 0.55).normalize(),
      size = [0.172, 0.138][k % 2],
      g = cloverShape(c, n, { size, up: Y, stem: false, line: 0.75, loose: 0 });
    leaves.push(seated(g.leaves, c, (q, i) => k + (Math.round(q.attributes.aux.getZ(i)) % 4) * 0.2 + 0.01));
    golden.push(
      seated(g.bead, c, -1),
      seated(
        cord(
          (t) =>
            c
              .clone()
              .addScaledVector(n, 0.004)
              .addScaledVector(X, 0)
              .add(on(a + Math.sin(t * TAU) * 0.036, HALO.r + 0.082, Math.cos(t * TAU) * 0.028).sub(on(a, HALO.r + 0.082))),
          0.0044,
          { loop: true, rows: 24, cols: 6 },
        ),
        c,
        -1,
      ),
    );
    // under every second clover a drop hangs on a fine link
    if (k % 2 === 0) {
      const h = (y) => on(a, HALO.r + 0.012, y);
      golden.push(
        seated(
          cord((t) => h(-0.03 - 0.05 * t), 0.0036, { rows: 6, cols: 6 }),
          M,
          -1,
        ),
        seated(ball(h(-0.085), 0.0095), M, -1),
      );
      stones.push(
        seated(
          sheet(14, 14, (v, u) => {
            const t = v * Math.PI,
              q = u * TAU,
              r = 0.0215 * Math.sin(t) * (1 - 0.42 * Math.cos(t));
            return h(-0.133 + 0.044 * Math.cos(t))
              .addScaledVector(X, r * Math.sin(q))
              .addScaledVector(Z, r * Math.cos(q));
          }),
          M,
          -1,
        ),
      );
    }
    // a pair of small leaves on either side of it
    for (const d of [-1, 1])
      for (const [far, size1] of [
        [0.2, 0.128],
        [0.31, 0.094],
      ]) {
        const b = a + d * far,
          e = on(b),
          along = on(b + d * 0.01)
            .sub(on(b - d * 0.01))
            .normalize(),
          out = e.clone().sub(M).normalize(),
          dir = along
            .clone()
            .addScaledVector(out, d * (far > 0.25 ? -0.5 : 0.55))
            .addScaledVector(Y, 0.45)
            .normalize(),
          up = Y.clone().addScaledVector(dir, -dir.dot(Y)).normalize(),
          side = V().crossVectors(dir, up);
        leaves.push(
          seated(
            sheet(8, 20, (v, u) => {
              const t = u * TAU,
                hx = Math.sin(t),
                hy = 0.5 - 0.5 * Math.cos(t),
                top = v < 0.6,
                r = top ? v / 0.6 : (1 - v) / 0.4,
                x = hx * r * 0.29 * (1 - 0.45 * hy),
                y = lerp(0.5, hy, r),
                p = e
                  .clone()
                  .addScaledVector(dir, y * size1)
                  .addScaledVector(side, x * size1)
                  .addScaledVector(up, size1 * (0.18 * Math.abs(x) + 0.12 * y * y + (top ? 0.05 : -0.02) * Math.sqrt(Math.max(0, 1 - r * r))));
              p.aux = [hx * r, y, k % 4, r];
              p.ink = 0.55;
              return p;
            }),
            e,
            k + (d > 0 ? 0.35 : 0.6) + far * 0.5,
          ),
        );
      }
  }
  return done();
}
