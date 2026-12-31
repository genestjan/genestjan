// The other stickers for her right upper arm, beside the holographic clover: a stained glass butterfly, a gold moon over clouds, a cut heart of emerald. Each has an outline in plain numbers (body.js cuts the sheet along it, also in the bake, where there is no canvas) and two pictures drawn once:
// the colours, and how every spot takes the light: red and green = how it lies (every pane and facet lies a little crooked in its own way), blue = what it is: 0 print, half = glass, full = gold leaf. toon.js (foil) turns that into light that jumps from pane to pane as one goes round her.
import * as THREE from 'three/webgpu';
import { TAU, clamp, lerp } from '../build.js';

const hyp = Math.hypot,
  oval = (x, y, a, b = a, n = 40) =>
    Array.from({ length: n }, (_, i) => {
      const t = (i / n) * TAU;
      return [x + Math.sin(t) * a, y + Math.cos(t) * b];
    }),
  flip = (list) => list.map(([x, y]) => [-x, y]).reverse();
// a closed soft line through a few points
const soft = (pts, n = 8) =>
  pts.flatMap((_, i) => {
    const at = (k) => pts[(i + k + pts.length) % pts.length],
      [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
    return Array.from({ length: n }, (_, j) => {
      const t = j / n;
      return [0, 1].map(
        (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3),
      );
    });
  });
const spark = (x, y, r, long = 1.35) =>
  Array.from({ length: 48 }, (_, i) => {
    const t = (i / 48) * TAU,
      s = Math.sin(t),
      c = Math.cos(t),
      k = r * (Math.abs(c) ** 0.6 + Math.abs(s) ** 0.6) ** (-1 / 0.6);
    return [x + s * k, y + c * k * long];
  });
const heart = (s, x = 0, y = 0, n = 72) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * TAU;
    return [x + s * 1.02 * Math.sin(t) ** 3, y + (s / 16.2) * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 1.6)];
  });

const WING = soft([
    [0.06, 0.12],
    [0.2, 0.52],
    [0.52, 0.9],
    [0.92, 0.96],
    [1.0, 0.66],
    [0.84, 0.3],
    [0.5, 0.04],
    [0.16, -0.02],
  ]),
  TAIL = soft([
    [0.08, -0.02],
    [0.4, 0.0],
    [0.72, -0.12],
    [0.78, -0.42],
    [0.58, -0.66],
    [0.5, -0.98],
    [0.4, -0.72],
    [0.2, -0.42],
  ]);
const CLOUD = [
  [-0.74, -0.52, 0.26],
  [-0.4, -0.66, 0.31],
  [0.02, -0.72, 0.34],
  [0.44, -0.64, 0.31],
  [0.76, -0.5, 0.24],
];
export const STICKERS = {
  butterfly: {
    size: 0.145,
    shape: [WING, flip(WING), TAIL, flip(TAIL), oval(0, 0.02, 0.09, 0.4), oval(0.2, 0.72, 0.05), oval(-0.2, 0.72, 0.05), oval(0, 0.55, 0.16, 0.2)],
  },
  moon: { size: 0.14, shape: [oval(0, 0.05, 0.84), ...CLOUD.map(([x, y, r]) => oval(x, y, r)), spark(0.68, 0.7, 0.28)] },
  heart: { size: 0.125, shape: [heart(0.98, 0, -0.04), spark(-0.78, -0.62, 0.3), spark(0.82, 0.72, 0.22)] },
};
// how far a place is from the drawing (under 0: in it), and the line of the scissors round it
const away = (poly, x, y) => {
  let d = 9,
    inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j],
      [bx, by] = poly[i],
      ex = bx - ax,
      ey = by - ay,
      t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1));
    d = Math.min(d, hyp(x - ax - ex * t, y - ay - ey * t));
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * ex) inside = !inside;
  }
  return inside ? -d : d;
};
export function cutOut(kind, rim = 0.105, n = 200) {
  const { shape } = STICKERS[kind],
    far = (x, y) => Math.min(...shape.map((p) => away(p, x, y))),
    edge = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      let r = 1.6;
      while (r > 0.3) {
        const d = far(Math.sin(a) * r, Math.cos(a) * r);
        if (d <= rim) break;
        r -= Math.max(0.004, (d - rim) * 0.6);
      }
      return r;
    });
  return edge.map((_, i) => {
    let q = 0,
      w = 0;
    for (let k = -3; k <= 3; k++) {
      const v = 4 - Math.abs(k);
      q += edge[(i + k + n) % n] * v;
      w += v;
    }
    return q / w;
  });
}

export const SCALE = 230 / 512; // from the place on the sticker to the place in the picture
const N = 1024,
  K = N * SCALE;
export function stickerArt(kind) {
  const make = () => {
      const cv = Object.assign(document.createElement('canvas'), { width: N, height: N }),
        g = cv.getContext('2d');
      g.lineJoin = g.lineCap = 'round';
      g.setTransform(K, 0, 0, -K, N / 2, N / 2);
      return { cv, g };
    },
    A = make(),
    M = make();
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  A.g.fillStyle = '#fdfffc';
  A.g.fillRect(-2, -2, 4, 4);
  M.g.fillStyle = 'rgb(128,128,0)';
  M.g.fillRect(-2, -2, 4, 4);
  const path = (g, p) => {
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    },
    tilt = (x, y, what) => `rgb(${Math.round(128 + 127 * clamp(x, -1, 1))},${Math.round(128 + 127 * clamp(y, -1, 1))},${what})`,
    GLASS = 128,
    LEAF = 255;
  const fill = (p, colour, lie = [0, 0], what = 0) => {
      path(A.g, p);
      A.g.fillStyle = colour;
      A.g.fill();
      path(M.g, p);
      M.g.fillStyle = tilt(...lie, what);
      M.g.fill();
    },
    stroke = (p, colour, wide, what = 0, shut = true, lie = [0, 0]) => {
      for (const [g, c] of [
        [A.g, colour],
        [M.g, tilt(...lie, what)],
      ]) {
        g.beginPath();
        p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        if (shut) g.closePath();
        g.lineWidth = wide;
        g.strokeStyle = c;
        g.stroke();
      }
    };
  const inside = (p, fn) => {
      for (const { g } of [A, M]) {
        g.save();
        path(g, p);
        g.clip();
      }
      fn();
      A.g.restore();
      M.g.restore();
    },
    fade = (x0, y0, x1, y1, list) => {
      const g = A.g.createLinearGradient(x0, y0, x1, y1);
      list.forEach((c, i) => g.addColorStop(i / (list.length - 1), c));
      return g;
    };
  const GOLD = '#e2b458',
    DEEP = '#0d4a41',
    star = (x, y, r, long) => {
      const p = spark(x, y, r, long);
      stroke(p, DEEP, 0.045);
      fill(p, GOLD, [0.1, 0.25], LEAF);
    };
  // her clover, small
  const clover = (x, y, s, what = GLASS) => {
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2,
        p = heart(0.47 * s).map(([u, v]) => {
          const q = v + 0.52 * s;
          return [x + u * Math.cos(a) + q * Math.sin(a), y - u * Math.sin(a) + q * Math.cos(a)];
        });
      stroke(p, DEEP, 0.05);
      fill(p, k % 2 ? '#63d79c' : '#8ceab0', [Math.sin(a) * 0.35, Math.cos(a) * 0.35], what);
    }
    fill(oval(x, y, 0.12 * s), GOLD, [0, 0], LEAF);
  };

  if (kind === 'butterfly') {
    // panes: rays from the root of the wing, cut across by curves; lead between them is gold
    const wing = (poly, root, rays, rings, shades, s) => {
      inside(poly, () => {
        for (let i = 0; i < rays.length - 1; i++)
          for (let j = 0; j < rings.length - 1; j++) {
            const at = (a, r) => [root[0] + s * Math.sin(a) * r, root[1] + Math.cos(a) * r],
              a0 = rays[i],
              a1 = rays[i + 1],
              shift = (i % 2) * 0.05,
              r0 = rings[j] - (j ? shift : 0),
              r1 = rings[j + 1] - shift,
              m = (a0 + a1) / 2,
              q = [
                ...Array.from({ length: 7 }, (_, k) => at(lerp(a0, a1, k / 6), r1 + 0.045 * Math.sin((k / 6) * Math.PI))),
                ...Array.from({ length: 7 }, (_, k) => at(lerp(a1, a0, k / 6), r0 + (j ? 0.045 * Math.sin((k / 6) * Math.PI) : 0))),
              ],
              [c0, c1] = shades[Math.min(j, shades.length - 1)];
            fill(q, fade(...at(m, r0), ...at(m, r1), [c0, c1]), [(rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.5], GLASS);
            stroke(q, GOLD, 0.026, LEAF, true, [0.2, 0.3]);
          }
      });
      stroke(poly, DEEP, 0.075);
      stroke(poly, GOLD, 0.034, LEAF, true, [0.2, 0.3]);
    };
    const jade = [
        ['#f4ffd9', '#bdf5c4'],
        ['#8ceeb8', '#38c795'],
        ['#27b196', '#128379'],
        ['#137f86', '#1a5f85'],
      ],
      low = [
        ['#fff3d2', '#ffd9b0'],
        ['#ffc2b8', '#f59ab6'],
        ['#e58bc0', '#a981d6'],
        ['#8f86dc', '#6a86d2'],
      ];
    for (const s of [-1, 1]) {
      const T = s > 0 ? TAIL : flip(TAIL),
        W = s > 0 ? WING : flip(WING);
      wing(T, [s * 0.05, 0.02], [1.35, 1.72, 2.02, 2.32, 2.62, 2.95, 3.3], [0, 0.3, 0.55, 0.78, 1.3], low, s);
      wing(W, [s * 0.04, 0.02], [0.05, 0.4, 0.62, 0.82, 1.03, 1.28, 1.7], [0, 0.36, 0.68, 0.98, 1.6], jade, s);
      const horn = Array.from({ length: 12 }, (_, i) => {
        const t = i / 11;
        return [s * (0.03 + 0.17 * t ** 1.4), 0.34 + 0.38 * t];
      });
      stroke(horn, DEEP, 0.055, 0, false);
      stroke(horn, GOLD, 0.022, LEAF, false);
      star(s * 0.2, 0.73, 0.07, 1);
    }
    const body = soft([
      [0, 0.42],
      [0.075, 0.3],
      [0.06, 0.14],
      [0.075, 0.0],
      [0.05, -0.2],
      [0, -0.42],
      [-0.05, -0.2],
      [-0.075, 0.0],
      [-0.06, 0.14],
      [-0.075, 0.3],
    ]);
    stroke(body, DEEP, 0.06);
    fill(body, GOLD, [0, 0.4], LEAF);
    for (const y of [0.06, -0.06, -0.17, -0.27])
      stroke(
        [
          [-0.05, y],
          [0, y - 0.02],
          [0.05, y],
        ],
        DEEP,
        0.016,
        0,
        false,
      );
  } else if (kind === 'moon') {
    const disc = oval(0, 0.05, 0.84, 0.84, 90);
    fill(disc, fade(0, 0.9, 0, -0.75, ['#10264a', '#14506a', '#2a9a8c', '#a6ecc0']), [0, 0.1], GLASS);
    inside(disc, () => {
      for (const [r, a] of [
        [0.72, 0.16],
        [0.52, 0.22],
      ]) {
        const p = oval(0.02, 0.1, r, r, 90);
        path(A.g, p);
        A.g.fillStyle = `rgba(150,240,210,${a * 0.5})`;
        A.g.fill();
      }
      for (let i = 0; i < 34; i++) {
        const a = rnd() * TAU,
          r = 0.8 * Math.sqrt(rnd()),
          s = 0.008 + 0.012 * rnd();
        fill(oval(Math.sin(a) * r, 0.05 + Math.cos(a) * r, s, s, 10), '#f7ffe2', [rnd() - 0.5, rnd() - 0.5], LEAF);
      }
    });
    stroke(disc, DEEP, 0.075);
    stroke(disc, GOLD, 0.036, LEAF, true, [0.1, 0.3]);
    // the crescent: beaten gold in small faces, so the light wanders over it
    const C = [-0.06, 0.12],
      R = 0.6,
      c2 = [0.14, 0.2],
      r2 = 0.5,
      moon = [
        ...Array.from({ length: 60 }, (_, i) => {
          const a = lerp(1.02, TAU - 0.12, i / 59);
          return [C[0] + Math.sin(a) * R, C[1] + Math.cos(a) * R];
        }),
      ],
      tip0 = moon.at(-1),
      tip1 = moon[0],
      angle = ([x, y]) => Math.atan2(x - c2[0], y - c2[1]),
      a0 = angle(tip0),
      a1 = angle(tip1) - TAU,
      d0 = hyp(tip0[0] - c2[0], tip0[1] - c2[1]),
      d1 = hyp(tip1[0] - c2[0], tip1[1] - c2[1]);
    for (let i = 0; i <= 50; i++) {
      const t = i / 50,
        a = lerp(a0, a1, t),
        r = lerp(lerp(d0, d1, t), r2, Math.sin(t * Math.PI) ** 0.5);
      moon.push([c2[0] + Math.sin(a) * r, c2[1] + Math.cos(a) * r]);
    }
    stroke(moon, DEEP, 0.085);
    fill(moon, GOLD, [0, 0.2], LEAF);
    inside(moon, () => {
      for (let i = 0; i < 26; i++) {
        const a = lerp(0.9, TAU + 0.1, i / 26),
          b = lerp(0.9, TAU + 0.1, (i + 1) / 26),
          q = [
            [C[0] + Math.sin(a) * 0.7, C[1] + Math.cos(a) * 0.7],
            [C[0] + Math.sin(b) * 0.7, C[1] + Math.cos(b) * 0.7],
            [C[0] + Math.sin(b) * 0.1, C[1] + Math.cos(b) * 0.1],
            [C[0] + Math.sin(a) * 0.1, C[1] + Math.cos(a) * 0.1],
          ];
        fill(q, i % 3 ? (i % 3 === 1 ? '#e2b458' : '#efc873') : '#d19c44', [(rnd() - 0.5) * 1.3, (rnd() - 0.5) * 1.3], LEAF);
      }
    });
    // her clover hangs from the upper tip
    stroke(
      [
        [tip1[0] - 0.02, tip1[1]],
        [0.28, 0.28],
      ],
      DEEP,
      0.045,
      0,
      false,
    );
    stroke(
      [
        [tip1[0] - 0.02, tip1[1]],
        [0.28, 0.28],
      ],
      GOLD,
      0.018,
      LEAF,
      false,
    );
    clover(0.27, 0.06, 0.24);
    for (const [x, y, r] of [
      [-0.02, 0.36, 0.09],
      [0.56, -0.08, 0.1],
      [-0.02, -0.06, 0.06],
    ])
      star(x, y, r, 1.3);
    // clouds with a curl, before the lower edge
    for (const [x, y, r] of CLOUD) stroke(oval(x, y, r), DEEP, 0.075);
    for (const [i, [x, y, r]] of CLOUD.entries())
      fill(oval(x, y, r), fade(0, y + r, 0, y - r, ['#fdfffa', '#e2f7ea', '#a9e2cd']), [i % 2 ? 0.3 : -0.3, 0.3], 0);
    for (const [x, y, r] of [CLOUD[1], CLOUD[3], CLOUD[2]]) {
      const curl = Array.from({ length: 30 }, (_, i) => {
        const t = i / 29,
          a = -1.2 + t * 5.4,
          q = r * lerp(0.74, 0.12, t);
        return [x + Math.sin(a) * q, y + Math.cos(a) * q];
      });
      stroke(curl, '#4fb796', 0.026, 0, false);
    }
    star(0.68, 0.7, 0.28);
  } else {
    // a brilliant in the shape of a heart: a flat table in the middle, a ring of long faces, a ring of small ones
    const y0 = -0.04,
      out = heart(0.98, 0, y0, 28),
      mid = heart(0.72, 0, y0 + 0.03, 28),
      table = heart(0.46, 0, y0 + 0.05, 28),
      shade = ['#0f7f6c', '#1fa283', '#45c795', '#86e9b4', '#c9fbd2', '#2fb4a0', '#58cfd0', '#157a78'],
      lie = (p, k) => {
        const x = p.reduce((s, q) => s + q[0], 0) / p.length,
          y = p.reduce((s, q) => s + q[1], 0) / p.length - y0,
          l = hyp(x, y) || 1;
        return [(x / l) * k + (rnd() - 0.5) * 0.7, (y / l) * k + (rnd() - 0.5) * 0.7];
      };
    stroke(out, DEEP, 0.1);
    fill(out, shade[1], [0, 0], GLASS);
    for (let i = 0; i < 28; i += 2) {
      const at = (p, k) => p[(i + k) % 28],
        face = (p, c, k) => {
          const l = lie(p, k);
          fill(p, c, l, GLASS);
        };
      const up = Math.cos((i / 28) * TAU - 0.7);
      face([at(out, 0), at(out, 1), at(mid, 1)], shade[up > 0 ? 3 : 0], 0.65);
      face([at(out, 1), at(out, 2), at(mid, 1)], shade[up > 0.3 ? 4 : up > -0.4 ? 5 : 7], 0.65);
      face([at(mid, 1), at(out, 2), at(mid, 3)], shade[up > 0 ? 2 : 1], 0.5);
      face([at(mid, 1), at(mid, 3), at(table, 2)], shade[up > 0 ? 6 : 2], 0.35);
      face([at(table, 0), at(mid, 1), at(table, 2)], shade[up > 0.2 ? 4 : up > -0.3 ? 2 : 5], 0.3);
    }
    fill(table, fade(-0.4, 0.4, 0.4, -0.4, ['#d9ffdc', '#7fe6b4', '#3fc39e']), [0.05, 0.1], GLASS);
    fill(oval(0, y0 + 0.05, 0.3), 'rgba(255,255,255,0)', [0, 0.05], GLASS);
    clover(0, y0 + 0.09, 0.27, LEAF);
    const seams = [];
    for (let i = 0; i < 28; i += 2) {
      const at = (p, k) => p[(i + k) % 28];
      seams.push([at(out, 0), at(mid, 1), at(out, 2)], [at(mid, 1), at(mid, 3)], [at(mid, 1), at(table, 2), at(mid, 3)]);
    }
    for (const s of seams) stroke(s, 'rgba(232,255,238,0.75)', 0.011, GLASS, false);
    stroke(table, 'rgba(240,255,240,0.9)', 0.018, GLASS);
    stroke(out, DEEP, 0.03);
    stroke(out, GOLD, 0.03, LEAF, true, [0.2, 0.2]);
    star(-0.78, -0.62, 0.3);
    star(0.82, 0.72, 0.22);
  }
  const map = (cv, colour) => {
    const t = new THREE.CanvasTexture(cv);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  };
  return { colour: map(A.cv, true), light: map(M.cv, false) };
}
