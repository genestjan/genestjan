// What flies and flashes round her: fine green light that rises about her, and small drawings that pop up beside her with an act of her face. The clovers and leaves in the air are in leaves.js.
// The drawings are real drawn animation: every one is fourteen pictures made by hand of strokes and fine ink, sixteen a second: it grows, throws off a few crumbs, stands and trembles a little, and breaks up again. Small and full of detail: large plain ones looked like stickers. They stand in the room, so her hair can cover them.
import * as THREE from 'three/webgpu';
import {
  instanceIndex,
  Fn,
  abs,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  dot,
  cos,
  float,
  fract,
  fwidth,
  length,
  max,
  mix,
  min,
  positionGeometry,
  sign,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { uniform } from './girl/values.js';
import { PULSE, noteOf } from './girl/pulse.js';
import { seeded } from './girl/build.js';
import { CLAUDE, VESPER } from './girl/who.js';
const own = (hex) => vec3(...new THREE.Color(hex).toArray()); // written as a colour, so the twin of a new character turns it into hers

const CELL = 256,
  SHOTS = 14,
  INK = '#0d3b35',
  POOL = 12,
  SPEED = 16,
  TAU = Math.PI * 2;
const ease = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return 1 - (1 - t) ** 3;
};
// ---- the hand that draws. All in a square from -1 to 1, y up; f: which of the eight pictures. grow: how far it is there, gone: how far it is broken up, r: a little unevenness that changes with every picture
const GROW = [0.3, 0.68, 1.0, 1.13, 1.08, 1.0, 0.98, 1, 1, 1, 1, 1, 1, 1],
  GONE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.46, 0.72, 0.92],
  FLY = [0, 0.06, 0.22, 0.42, 0.6, 0.76, 0.9, 1, 1, 1, 0.2, 0.45, 0.7, 0.9],
  UP = 6,
  HOLD = 4; // UP pictures to grow, HOLD while it stands, the rest to go
function pen(g, f, seed) {
  const rnd = seeded(seed * 97 + f * 13 + 1),
    r = (k = 1) => (rnd() - 0.5) * 2 * k,
    grow = GROW[f],
    gone = GONE[f],
    fly = FLY[f],
    beat = f >= UP && f < UP + HOLD ? ((f - UP) / HOLD) * TAU : 0;
  const shape = (pts) => {
    g.beginPath();
    pts.forEach(([x, y, a, b, c, d], i) => (i === 0 ? g.moveTo(x, y) : a === undefined ? g.lineTo(x, y) : g.bezierCurveTo(x, y, a, b, c, d)));
    g.closePath();
  };
  const paint = (fill, w = 0.06, ink = INK) => {
    g.lineJoin = 'round';
    if (w) {
      g.lineWidth = w * 2;
      g.strokeStyle = ink;
      g.stroke();
    }
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
  };
  // a stroke of a brush along a way: thin, thick, thin
  const brush = (at, w, fill, a = 0, b = 1) => {
    const L = [],
      R = [],
      n = 40;
    if (b - a < 0.02) return;
    for (let i = 0; i <= n; i++) {
      const t = a + ((b - a) * i) / n,
        [x, y] = at(t),
        [x1, y1] = at(t + 0.004),
        l = Math.hypot(x1 - x, y1 - y) || 1,
        h = w * Math.sin((Math.PI * (i + 0.4)) / (n + 0.8)) ** 0.7;
      L.push([x - ((y1 - y) / l) * h, y + ((x1 - x) / l) * h]);
      R.unshift([x + ((y1 - y) / l) * h, y - ((x1 - x) / l) * h]);
    }
    shape([...L, ...R]);
    if (fill) {
      g.fillStyle = fill;
    }
  };
  return {
    r,
    grow,
    gone,
    fly,
    beat,
    shape,
    paint,
    brush,
    in: (x, y, k, a, fn) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.scale(k, k);
      fn();
      g.restore();
    },
  };
}
// one heart-shaped leaf with its point in the middle
const leaf = (q) =>
  q.shape([
    [0, 0.02],
    [-0.2, 0.16, -0.52, 0.36, -0.44, 0.68],
    [-0.37, 0.92, -0.1, 0.93, 0, 0.74],
    [0.1, 0.93, 0.37, 0.92, 0.44, 0.68],
    [0.52, 0.36, 0.2, 0.16, 0, 0.02],
  ]);
// what flies off as a drawing appears and as it breaks up: specks, tiny crosses and short strokes, few and small
const crumbs = (g, q, c1, c2, n = 7, r0 = 0.62) => {
  const k = q.fly;
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.7 + (i % 3) * 0.17,
      r = r0 + (0.3 + 0.06 * (i % 3)) * k,
      w = 0.036 * (1 - k) * (1 + 0.5 * (i % 2));
    q.in(Math.cos(a) * r, Math.sin(a) * r, 1, a, () => {
      if (i % 3 === 0) {
        q.shape([
          [0, w * 2.1],
          [w * 0.3, w * 0.3, w * 0.3, w * 0.3, w * 2.1, 0],
          [w * 0.3, -w * 0.3, w * 0.3, -w * 0.3, 0, -w * 2.1],
          [-w * 0.3, -w * 0.3, -w * 0.3, -w * 0.3, -w * 2.1, 0],
          [-w * 0.3, w * 0.3, -w * 0.3, w * 0.3, 0, w * 2.1],
        ]);
      } else if (i % 3 === 1) {
        g.beginPath();
        g.ellipse(0, 0, w, w, 0, 0, TAU);
      } else
        q.shape([
          [-w * 2.4, 0],
          [0, w * 0.6],
          [w * 2.4, 0],
          [0, -w * 0.6],
        ]);
      q.paint(i % 2 ? c1 : c2, 0.016);
    });
  }
};
const star4 = (q, long, side, m) => {
  const p = [[0, long]];
  for (let i = 0; i < 4; i++) {
    const b = (i * TAU) / 4 + TAU / 8,
      n = ((i + 1) * TAU) / 4,
      R = i % 2 ? long : side;
    p.push([Math.sin(b) * m, Math.cos(b) * m, Math.sin(b) * m, Math.cos(b) * m, Math.sin(n) * R, Math.cos(n) * R]);
  }
  q.shape(p);
};
// one leaf with all that is in it: light half, pale band, veins, a light rim
const clad = (g, q, ink = true) => {
  if (VESPER) {
    q.in(0, 0.45, 0.6, 0.2, () => {
      star4(q, 1, 0.75, 0.13);
      q.paint('#e23a4c', ink ? 0.04 : 0);
    });
    return;
  }
  if (ink) {
    leaf(q);
    q.paint(INK, 0.042);
  }
  leaf(q);
  q.paint('#46bd80', 0);
  g.save();
  leaf(q);
  g.clip();
  q.shape([
    [-0.6, 1],
    [0, 1],
    [0, 0],
    [-0.6, 0],
  ]);
  q.paint('#8fe79b', 0);
  g.beginPath();
  g.moveTo(-0.52, 0.46);
  g.quadraticCurveTo(-0.26, 0.74, 0, 0.5);
  g.quadraticCurveTo(0.26, 0.74, 0.52, 0.46);
  g.lineWidth = 0.075;
  g.strokeStyle = '#dcffc9';
  g.stroke();
  g.lineCap = 'round';
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(0, 0.16 + i * 0.13);
      g.quadraticCurveTo(s * 0.13, 0.22 + i * 0.13, s * 0.34, 0.4 + i * 0.13);
      g.lineWidth = 0.014;
      g.strokeStyle = '#1c7d5b';
      g.stroke();
    }
  g.beginPath();
  g.moveTo(0, 0.04);
  g.lineTo(0, 0.7);
  g.lineWidth = 0.026;
  g.strokeStyle = '#17684e';
  g.stroke();
  leaf(q);
  g.lineWidth = 0.05;
  g.strokeStyle = '#d3ffb9';
  g.globalAlpha = 0.75;
  g.stroke();
  g.restore();
};
const DRAW = {
  // a four-leaved clover: a stalk grows, leaf after leaf opens, stands, and the leaves let go one by one
  clover(g, q) {
    if (VESPER) {
      /* hers is the morning star */ const k = q.grow * (1 - q.gone);
      q.in(0, 0, k * 0.62, TAU / 8 + q.r(0.03), () => {
        star4(q, 0.95, 0.95, 0.13);
        q.paint('#c4213a', 0.035);
      });
      q.in(0, 0, k * 0.9, q.r(0.03), () => {
        star4(q, 1.1, 0.8, 0.13);
        q.paint('#ff5b64', 0.034);
        g.save();
        star4(q, 1.1, 0.8, 0.13);
        g.clip();
        q.shape([
          [0, -1.2],
          [0, 1.2],
          [1, 1.2],
          [1, -1.2],
        ]);
        q.paint('#d42a42', 0);
        g.restore();
        star4(q, 0.5, 0.36, 0.06);
        q.paint('#fff1ec', 0);
      });
      crumbs(g, q, '#ffb3ac', '#ff5b64');
      return;
    }
    if (CLAUDE) {
      /* hers is the burst: ray after ray shoots out, and they let go one by one */ for (const ink of [1, 0])
        for (let i = 0; i < 12; i++) {
          const own = Math.min(1.1, Math.max(0, q.grow * 1.6 - i * 0.05)),
            off = Math.min(1, Math.max(0, q.gone * 1.5 - i * 0.04)),
            l = [0.92, 0.76, 0.86, 0.72, 0.95, 0.78, 0.88][i % 7] * own,
            a = (i / 12) * TAU + q.r(0.02) + q.grow * 0.25,
            w = 0.062 * (1 - off) + ink * 0.036;
          if (l < 0.05 || off >= 1) continue;
          q.in(0, 0, 1, a, () => {
            q.shape([
              [-w, off * l - ink * 0.02],
              [w, off * l - ink * 0.02],
              [w * 0.9, l + ink * 0.036],
              [-w * 0.9, l + ink * 0.036],
            ]);
            q.paint(ink ? INK : i % 2 ? '#ffb35c' : '#ff8b45', 0);
          });
        }
      crumbs(g, q, '#ffd9a0', '#fff3b8');
      return;
    }
    const turn = 0.12 + q.r(0.02) - (1 - Math.min(1, q.grow)) * 0.9;
    if (!q.gone) {
      const at = (t) => [0.06 + 0.16 * t * t, -0.06 - 0.8 * t * Math.min(1, q.grow)];
      q.brush(at, 0.05, 0);
      q.paint('#5fcf8d', 0.03);
    }
    for (let i = 0; i < 4; i++) {
      const own = Math.min(1.08, Math.max(0, q.grow * 1.5 - i * 0.14)),
        off = Math.max(0, q.gone * 1.25 - i * 0.12),
        k = 0.86 * own * (1 - Math.min(1, off) * 0.8);
      if (k < 0.05) continue;
      const a = turn + Math.PI / 4 + (i * TAU) / 4;
      q.in(Math.sin(-a) * off * 0.4, Math.cos(a) * off * 0.4 - off * off * 0.2, k, a + off * (i % 2 ? 0.8 : -0.8), () => clad(g, q));
    }
    if (!q.gone) {
      g.beginPath();
      g.ellipse(0, 0, 0.05, 0.05, 0, 0, TAU);
      q.paint('#ffe9a4', 0.022);
    }
    crumbs(g, q, '#dcffc9', '#fff3b8');
  },
  // a star of light: a long cross, a small one turned across it, a fine ring of dashes that opens round it
  // one leaf that sails away, its stalk behind it
  leaf(g, q) {
    q.in(0, -0.42, 0.95 * q.grow * (1 - q.gone), 0.18 + 0.1 * Math.sin(q.beat) + q.gone * 0.8, () => {
      if (q.gone < 0.6) {
        q.brush((t) => [-0.1 * t * t, 0.04 - 0.42 * t], 0.045, 0);
        q.paint('#5fcf8d', 0.03);
      }
      clad(g, q);
    });
  },
  spark(g, q) {
    const k = q.grow * (1 - q.gone);
    if (q.fly > 0 && q.fly < 1) {
      g.lineWidth = 0.022 * (1 - q.fly) + 0.004;
      g.strokeStyle = '#ffeeb0';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.1;
        g.beginPath();
        g.arc(0, 0, 0.36 + 0.42 * q.fly, a, a + 0.24 * (1 - q.fly) + 0.02);
        g.stroke();
      }
    }
    q.in(0, 0, k * 0.52, TAU / 8 + q.r(0.03), () => {
      star4(q, 0.72, 0.72, 0.1);
      q.paint('#a9efb4', 0.035);
    });
    q.in(0, 0, k * 0.86, q.r(0.03), () => {
      star4(q, 1.08, 0.74, 0.1);
      q.paint('#fff4c4', 0.034);
      g.save();
      star4(q, 1.08, 0.74, 0.1);
      g.clip();
      q.shape([
        [0, -1.2],
        [0, 0],
        [0.9, 0],
        [0.9, -1.2],
      ]);
      q.paint('#ffd98a', 0);
      g.restore();
      star4(q, 0.52, 0.36, 0.06);
      q.paint('#ffffff', 0);
    });
    for (const [x, y, z] of [
      [0.55, 0.5, 0.2],
      [-0.52, -0.5, 0.15],
      [0.5, -0.42, 0.1],
    ])
      q.in(x * (1 + q.gone * 0.4), y * (1 + q.gone * 0.4), z * k, q.r(0.1), () => {
        star4(q, 1.1, 0.85, 0.13);
        q.paint('#fff7d2', 0.09);
      });
  },
  // a curl of wind: three strokes of unequal length, drawn from the tail to the head and wiped away from the tail, with a leaf that rides on it
  swirl(g, q) {
    const b = Math.min(1, q.grow);
    for (const [d, w, from, to, c] of [
      [0, 0.075, 0, 1, '#86e2b0'],
      [-0.13, 0.03, 0.05, 0.62, '#c9ffd6'],
      [0.12, 0.024, 0.12, 0.5, '#5cc79b'],
    ]) {
      const at = (t) => {
          const a = 0.6 + t * 7.2,
            r = (0.84 + d) * (1 - t) ** 0.85 + 0.09;
          return [Math.cos(a) * r - 0.02, Math.sin(a) * r * 0.86];
        },
        lead = from + (to - from) * Math.min(0.99, q.gone * 1.05),
        end = from + (to - from) * b;
      if (end - lead < 0.03) continue;
      q.brush(at, w, 0, lead, end);
      q.paint(c, d ? 0.014 : 0.03);
      if (!d && !q.gone) {
        q.brush(at, 0.022, 0, 0.06, end * 0.82);
        q.paint('#f1ffe2', 0);
      }
    }
    const a = 0.6 + Math.min(1, q.grow) * 0.9 + q.gone * 1.4;
    if (q.gone < 0.7)
      q.in(Math.cos(a) * 0.86, Math.sin(a) * 0.74, 0.3 * (1 - q.gone), a - 0.4, () => {
        g.translate(0, -0.45);
        clad(g, q);
      });
    crumbs(g, q, '#dcffc9', '#86e2b0', 5, 0.7);
  },
  // a heart, faceted like a small stone; it breaks into three
  heart(g, q) {
    const one = (x, y, k, a) =>
      q.in(x, y, k, a, () => {
        g.translate(0, -0.86);
        g.scale(1.62, 1.8);
        leaf(q);
        q.paint('#ff93a6', 0.03, '#6d1f35');
        g.save();
        leaf(q);
        g.clip();
        q.shape([
          [0.08, 0],
          [0.6, 0],
          [0.6, 1],
          [0.36, 0.95],
          [0.42, 0.55, 0.28, 0.3, 0.08, 0],
        ]);
        q.paint('#e8627f', 0);
        q.shape([
          [-0.5, 0.52],
          [-0.24, 0.58],
          [0, 0.4],
          [0, 0.05],
          [-0.3, 0.25],
        ]);
        q.paint('#ffb1bd', 0);
        q.shape([
          [-0.24, 0.58],
          [-0.12, 0.8],
          [0, 0.72],
          [0, 0.4],
        ]);
        q.paint('#ffc9cf', 0);
        g.beginPath();
        g.moveTo(0, 0.74);
        g.lineTo(0, 0.06);
        g.moveTo(0, 0.4);
        g.lineTo(0.26, 0.6);
        g.moveTo(0, 0.4);
        g.lineTo(-0.24, 0.58);
        g.lineWidth = 0.012;
        g.strokeStyle = '#fff0ee';
        g.stroke();
        g.restore();
        g.beginPath();
        g.ellipse(-0.26, 0.72, 0.075, 0.036, 0.6, 0, TAU);
        g.fillStyle = '#fffaf6';
        g.fill();
        g.beginPath();
        g.ellipse(-0.35, 0.6, 0.022, 0.02, 0, 0, TAU);
        g.fill();
      });
    crumbs(g, q, '#ffd3d8', '#ff93a6', 6, 0.66);
    if (!q.gone) return one(0, 0, q.grow, q.r(0.04));
    for (const [x, y, a] of [
      [-0.5, 0.1, 0.3],
      [0.46, 0.32, -0.3],
      [0.08, -0.4, 0],
    ])
      one(x * (0.6 + q.gone * 0.6), y * (0.6 + q.gone * 0.8), 0.4 * (1 - q.gone * 0.7), a);
  },
  note(g, q) {
    crumbs(g, q, '#dcffc9', '#7fe0ad', 6, 0.7);
    for (const [x, w, c] of [
      [-0.66, 0.016, '#c9ffd6'],
      [-0.8, 0.012, '#5cc79b'],
    ])
      if (!q.gone && q.grow > 0.9) {
        q.brush((t) => [x + 0.05 * Math.sin(t * 6 + q.beat), -0.35 + t * 0.7], w, 0);
        g.fillStyle = c;
        g.fill();
      }
    q.in(0.06, 0, 0.92 * q.grow * (1 - q.gone * 0.8), 0.1 + q.r(0.03) + 0.09 * Math.sin(q.beat * 1.6), () => {
      const body = () => {
        g.beginPath();
        g.ellipse(-0.45, -0.52, 0.25, 0.18, 0.35, 0, TAU);
        g.moveTo(0.65, -0.34);
        g.ellipse(0.42, -0.36, 0.25, 0.18, 0.35, 0, TAU);
        g.moveTo(-0.29, -0.5);
        g.lineTo(-0.29, 0.52);
        g.lineTo(0.67, 0.72);
        g.lineTo(0.67, -0.34);
        g.lineTo(0.57, -0.34);
        g.lineTo(0.57, 0.42);
        g.lineTo(-0.19, 0.26);
        g.lineTo(-0.19, -0.5);
        g.closePath();
      };
      body();
      q.paint('#7fe0ad', 0.038);
      g.save();
      body();
      g.clip();
      g.fillStyle = '#3fae86';
      g.fillRect(-1, -1, 2, 0.52);
      g.fillStyle = '#c4ffd2';
      q.shape([
        [-0.29, 0.52],
        [0.67, 0.72],
        [0.67, 0.65],
        [-0.29, 0.45],
      ]);
      g.fill();
      g.restore();
      for (const [x, y] of [
        [-0.54, -0.46],
        [0.33, -0.3],
      ]) {
        g.beginPath();
        g.ellipse(x, y, 0.07, 0.03, 0.4, 0, TAU);
        g.fillStyle = '#eafff0';
        g.fill();
      }
    });
  },
  // pointed strokes that fly out from a middle left free, long and short, with fine ones between
  burst(g, q) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.2 + q.r(0.02),
        kind = i % 4,
        k = [1, 0.5, 0.74, 0.5][kind],
        r0 = 0.36 + 0.55 * q.gone + 0.1 * (q.grow - 1),
        r1 = Math.min(0.98, 0.36 + (0.6 * k + q.r(0.02)) * q.grow + 0.2 * q.gone);
      if (r1 <= r0 + 0.02) continue;
      const w = [0.085, 0.022, 0.065, 0.022][kind] * (1 - q.gone),
        p = (r, d) => [Math.cos(a) * r - Math.sin(a) * d, Math.sin(a) * r + Math.cos(a) * d],
        m = lerp3(r0, r1);
      q.shape([p(r0, 0), p(m, w), p(r1, 0), p(m, -w)]);
      q.paint(kind % 2 ? '#d5ffdc' : kind ? '#86e2b0' : '#fff3b8', kind % 2 ? 0.014 : 0.03);
      if (!(kind % 2)) {
        q.shape([p(r0, 0), p(m, -w), p(r1, 0)]);
        q.paint(kind ? '#54bd92' : '#ffd277', 0);
      }
    }
  },
  bang(g, q) {
    crumbs(g, q, '#fff3b8', '#ffc95e', 6, 0.66);
    for (const s of [-1, 1])
      if (!q.gone && q.grow > 0.9) {
        q.brush((t) => [s * (0.42 + 0.24 * t), 0.5 + 0.2 * t + q.r(0.01)], 0.022, 0);
        q.paint('#fff3b8', 0.014);
        q.brush((t) => [s * (0.42 + 0.2 * t), 0.24 - 0.02 * t], 0.018, 0);
        q.paint('#fff3b8', 0.014);
      }
    q.in(0, 0, 0.94 * q.grow * (1 - q.gone * 0.7), -0.1 + q.r(0.03), () => {
      const top = () =>
        q.shape([
          [-0.095, -0.2],
          [-0.21, 0.72],
          [-0.21, 0.92, 0.21, 0.92, 0.21, 0.72],
          [0.095, -0.2],
          [0.05, -0.26, -0.05, -0.26, -0.095, -0.2],
        ]);
      top();
      q.paint('#fff3b8', 0.04);
      g.save();
      top();
      g.clip();
      q.shape([
        [0.05, -0.4],
        [0.05, 0.9],
        [0.4, 0.9],
        [0.4, -0.4],
      ]);
      q.paint('#ffc55a', 0);
      g.fillStyle = '#ffffff';
      q.shape([
        [-0.13, 0.7],
        [-0.07, 0.72],
        [-0.05, 0.3],
        [-0.085, 0.3],
      ]);
      g.fill();
      g.restore();
      q.in(0, -0.58, 1, 0, () => {
        star4(q, 0.2, 0.2, 0.115);
        q.paint('#fff3b8', 0.04);
        q.shape([
          [0, -0.2],
          [0, 0.2],
          [0.2, 0],
        ]);
        q.paint('#ffc55a', 0);
      });
    });
  },
  // a little cloud of steam: puffs of unequal size, a shaded underside, curls inside
  puff(g, q) {
    const L = [
        [-0.5, -0.14, 0.24],
        [-0.2, 0.08, 0.32],
        [0.18, 0.16, 0.36],
        [0.52, -0.08, 0.26],
        [0.02, -0.2, 0.34],
      ],
      k = q.grow;
    for (const ink of [1, 0])
      for (const [i, [x, y, r]] of L.entries()) {
        const R = r * k * (1 - q.gone * (0.6 + 0.1 * i)) + q.r(0.006);
        if (R < 0.02) continue;
        g.beginPath();
        g.ellipse(x * k * (1 + q.gone * 0.6), y * k + q.gone * 0.3, R + (ink ? 0.036 : 0), R + (ink ? 0.036 : 0), 0, 0, TAU);
        g.fillStyle = ink ? INK : '#f6fff4';
        g.fill();
      }
    if (q.gone) return;
    g.save();
    g.beginPath();
    for (const [x, y, r] of L) {
      g.moveTo(x * k + r * k, y * k);
      g.ellipse(x * k, y * k, r * k, r * k, 0, 0, TAU);
    }
    g.clip();
    g.fillStyle = '#c3e8d6';
    g.beginPath();
    g.ellipse(0.1, -0.52 * k, 0.86 * k, 0.32 * k, 0, 0, TAU);
    g.fill();
    g.restore();
    g.lineCap = 'round';
    g.strokeStyle = '#5b9d8b';
    g.lineWidth = 0.02;
    for (const [x, y, r, a] of [
      [0.2, 0.18, 0.17, 0.3],
      [-0.24, 0.08, 0.13, 1.1],
    ]) {
      g.beginPath();
      g.arc(x * k, y * k, r * k, a, a + 3.6);
      g.stroke();
    }
  },
};
const lerp3 = (a, b) => a + (b - a) * 0.38,
  KINDS = Object.keys(DRAW);

export function createFx(scene, camera, sun) {
  const U = { time: uniform(0) },
    t = U.time,
    one = new THREE.PlaneGeometry(2, 2);
  // ---- Fine points of light in the air round her; the leaves and clovers among them are real ones (leaves.js). seat: angle, height, distance, chance
  // They ride on one slow wind that goes round her and up: near each other they move alike, so it is a stream of air and not a cloud of flies.
  // nothing of it passes before her: between her and the eye it is gone, beside her and behind her it is there
  const clearOf = (p) => {
    const ex = cameraWorldMatrix.element(0).xyz,
      back = cameraWorldMatrix.element(2).xyz,
      axis = vec3(0, p.y, 0),
      side = abs(dot(p.sub(axis), ex)),
      ahead = dot(p.sub(axis), back),
      wide = mix(float(1.75), float(2.3), smoothstep(-2.5, -5.5, p.y));
    return max(smoothstep(wide.mul(0.78), wide, side), smoothstep(0.2, -0.4, ahead));
  };
  {
    const rnd = seeded(23),
      n = 54,
      more = 130 /* that are only there while her song plays: the more sounds, the more of them */,
      g = new THREE.InstancedBufferGeometry();
    g.index = one.index;
    g.setAttribute('position', one.attributes.position);
    g.instanceCount = n + more;
    g.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: (n + more) * 4 }, rnd)), 4));
    const s = attribute('seat', 'vec4'),
      h = s.w,
      m = new THREE.NodeMaterial(),
      hit = noteOf(fract(s.x.mul(3))) /* neighbours light up together, on the notes of one pitch */,
      here = mix(float(1), smoothstep(0, 0.14, PULSE.crowd.mul(1.1).sub(float(instanceIndex).sub(n).div(more))), step(n - 0.5, float(instanceIndex)));
    Object.assign(m, { transparent: true, depthWrite: false });
    const rise = fract(s.y.add(t.mul(h.mul(0.01).add(0.011)))),
      y = rise.mul(11.4).sub(9.7),
      a = s.x
        .mul(TAU)
        .add(t.mul(0.085))
        .add(y.mul(0.16))
        .add(sin(t.mul(0.33).add(y.mul(0.7)).add(s.x.mul(6.28))).mul(0.24)),
      r = s.z
        .mul(2.2)
        .add(1.7)
        .add(sin(t.mul(0.27).add(y.mul(0.9)).add(s.x.mul(9))).mul(0.26)),
      p = vec3(sin(a).mul(r), y.add(sin(t.mul(0.5).add(a.mul(2))).mul(0.16)), cos(a).mul(r));
    m.vertexNode = cameraProjectionMatrix.mul(
      cameraViewMatrix
        .mul(vec4(p, 1))
        .add(vec4(positionGeometry.xy.mul(h.mul(h).mul(0.012).add(0.009)).mul(hit.mul(1.25).add(1).sub(PULSE.dance.mul(0.2))), 0, 0)),
    );
    const at = varying(positionGeometry.xy),
      v = varying(
        vec2(
          smoothstep(0, 0.1, rise)
            .mul(smoothstep(1, 0.86, rise))
            .mul(
              mix(
                sin(t.mul(h.mul(1.3).add(0.7)).add(h.mul(60)))
                  .mul(0.42)
                  .add(0.58),
                hit.mul(1.5).max(PULSE.burst).add(PULSE.swell.mul(0.45)).add(0.05),
                PULSE.dance,
              ),
            )
            .mul(here),
          h,
        ),
      ),
      day = varying(sun.beam(p).mul(sun.U.power).min(1.2)),
      free = varying(clearOf(p));
    m.fragmentNode = Fn(() => {
      const l = length(at),
        w = fwidth(l),
        point = smoothstep(float(0.34).add(w), float(0.34).sub(w), l).add(
          smoothstep(1, 0.1, l).pow(2).mul(0.42),
        ) /* a clear speck with a breath of light round it */,
        light = mix(CLAUDE ? vec3(1, 0.5, 0.16) : own('#6ff9ae'), CLAUDE ? vec3(1, 0.8, 0.36) : own('#daffa2'), fract(v.y.mul(17))).mul(
          day.mul(0.9).add(0.85),
        );
      return vec4(light, point.min(1).mul(v.x).mul(free).mul(0.95));
    })();
    const o2 = new THREE.Mesh(g, m);
    o2.frustumCulled = false;
    o2.renderOrder = 13;
    scene.add(o2);
  }

  // ---- the drawings, all on one sheet
  const cv = Object.assign(document.createElement('canvas'), { width: CELL * SHOTS, height: CELL * KINDS.length }),
    g = cv.getContext('2d');
  KINDS.forEach((k, j) => {
    for (let f = 0; f < SHOTS; f++) {
      g.save();
      g.beginPath();
      g.rect(f * CELL, j * CELL, CELL, CELL);
      g.clip();
      g.translate((f + 0.5) * CELL, (j + 0.5) * CELL);
      g.scale(CELL * 0.45, -CELL * 0.45);
      DRAW[k](g, pen(g, f, j + 1));
      g.restore();
    }
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.premultiplyAlpha = true;
  const place = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4),
    look = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4);
  for (const a of [place, look]) a.setUsage(THREE.DynamicDrawUsage);
  const live = Array.from({ length: POOL }, () => null);
  {
    const q = new THREE.InstancedBufferGeometry();
    q.index = one.index;
    q.setAttribute('position', one.attributes.position);
    q.instanceCount = POOL;
    q.setAttribute('place', place);
    q.setAttribute('look', look);
    const p = attribute('place', 'vec4'),
      l = attribute('look', 'vec4'),
      m = new THREE.NodeMaterial();
    Object.assign(m, {
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const c = cos(l.z),
      z = sin(l.z),
      o = positionGeometry.xy,
      turned = vec2(o.x.mul(c).sub(o.y.mul(z)), o.x.mul(z).add(o.y.mul(c))).mul(p.w);
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p.xyz, 1)).add(vec4(turned, 0, 0)));
    const uv = varying(vec2(o.x.mul(0.5).add(0.5).add(l.y).div(SHOTS), float(1).sub(o.y.mul(-0.5).add(0.5).add(l.x).div(KINDS.length)))),
      a = varying(l.w);
    m.fragmentNode = Fn(() => texture(map, uv).mul(a))();
    const mesh = new THREE.Mesh(q, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 14;
    scene.add(mesh);
  }

  let clock = 0,
    view = 10;
  const X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    HEAD = new THREE.Vector3(0, -0.2, 0),
    AT = new THREE.Vector3();
  // Beside her and behind her edge, never over her: they start at her outline and go outward. girth: how wide she is at a height (from the middle of her face). from: a place on her where it flies out of (the eye that winks), the only thing that may pass before her
  const girth = (y) => 1.38 + 0.5 * Math.min(1, Math.max(0, (-y - 1.4) / 1.2)) + 0.5 * Math.min(1, Math.max(0, (-y - 3.5) / 1.5));
  // x, y: how far to the right and up of the middle of her face on the picture, in heads; long: how many pictures it stands
  function pop(kind, { x = 1.2, y = 0.4, z = 0.35, size = 0.45, long = 14, face = false, from = null } = {}) {
    const i = live.findIndex((o) => !o),
      k = face ? 1 + 0.75 * Math.min(1, Math.max(0, (view - 4) / 8)) : 1;
    if (i < 0) return;
    const S = size * k * 0.62,
      side = Math.sign(x),
      room = (view * camera.aspect) / 2 - S * 0.95;
    live[i] = {
      kind: KINDS.indexOf(kind),
      born: clock,
      size: S,
      long,
      from,
      turn: (Math.random() - 0.5) * 0.3,
      side,
      x: side * Math.max(from ? 0.9 : Math.min(room, girth(y) + S * 0.25), Math.min(room, Math.abs(x) * (face ? 0.7 + 0.3 * k : 1))),
      y,
      z: from ? 1.1 : -1.2,
    };
  }
  // a new act: what the last one left breaks up at once
  const hush = () => {
    for (const o of live) if (o) o.long = Math.min(o.long, Math.max(0, Math.floor((clock - o.born) * SPEED) - 4));
  };
  function update(dt, time, tall) {
    t.value = time;
    clock += dt;
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(X, Y, Z);
    /* they stay beside her as one sees her, also while one goes round */ view = tall;
    for (let i = 0; i < POOL; i++) {
      const o = live[i];
      if (!o) {
        place.array[i * 4 + 3] = 0;
        continue;
      }
      const n = Math.floor((clock - o.born) * SPEED),
        stand = n - UP,
        f = n < UP ? n : stand < o.long ? UP + ((stand >> 1) % HOLD) : UP + HOLD + Math.floor(stand - o.long);
      if (f >= SHOTS) {
        live[i] = null;
        place.array[i * 4 + 3] = 0;
        continue;
      }
      const age = clock - o.born,
        off = 0.34 * ease(age / 1.6),
        up = 0.12 * ease(age / 1.4),
        fly = o.from ? 1 + 2.2 * (Math.min(1, age / 0.55) - 1) ** 3 + 1.2 * (Math.min(1, age / 0.55) - 1) ** 2 : 1,
        px = o.from ? o.from[0] + (o.x - o.from[0]) * fly : o.x,
        py = o.from ? o.from[1] + (o.y - o.from[1]) * fly + 0.12 * Math.sin(Math.PI * Math.min(1, fly)) : o.y;
      AT.copy(HEAD)
        .addScaledVector(X, px + o.side * off)
        .addScaledVector(Y, py + up)
        .addScaledVector(Z, o.z);
      place.array.set([AT.x, AT.y, AT.z, o.size * (o.from ? 0.35 + 0.65 * ease(age / 0.4) : 1)], i * 4);
      look.array.set([o.kind, f, o.turn, f >= UP + HOLD ? 1 - (f - UP - HOLD) * 0.16 : 1], i * 4);
    }
    place.needsUpdate = look.needsUpdate = true;
  }
  return { pop, hush, update, sheet: cv, drawn: { map, row: KINDS.indexOf('note'), rows: KINDS.length, shots: SHOTS } };
}
