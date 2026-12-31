// The mouth as a real part, like the eyes: the skin has an opening that is shut at rest, its line lies on the lips, and behind it are the hollow, the teeth and the tongue.
// It is one shape with a few measures (SHAPE); a mood (mood.js) changes the measures and every point is worked out anew, on the skin of her face. The opening in the skin (toon.js, openings) is cut by the same measures.
import * as THREE from 'three/webgpu';
import { TAU, V, merge, sheet, smooth } from './build.js';
import { faceZ } from './head.js';
import { CLAUDE, VESPER } from './who.js';

// y: its height; bow: how far the corners turn up (under 0: down); tilt: one corner higher; half: half its width; up, down: how far it is open; tongue: how far she sticks it out; side: moved to her left
export const SHAPE = { y: -0.741, bow: 2.6, tilt: 0.03, half: 0.088, up: 0, down: 0, tongue: 0, side: 0 };
// Claude's smile is a little lopsided. (A fang on its higher side made a vampire of her)
if (CLAUDE) Object.assign(SHAPE, { tilt: 0.026, half: 0.11, bow: 3.5 });
// Vesper's is small and nearly straight; one corner knows better
if (VESPER) Object.assign(SHAPE, { y: -0.745, tilt: 0.02, half: 0.092, bow: -0.75 });
export const ARCH = 0.54; // how round the open mouth runs into its corners: 1 pointed like a leaf, 0.5 a half ellipse; pointed corners made her smile hard
export const FLAT = 60; // the corners run out level again
const E = 1e-3,
  on = (x, y, o) => {
    const z = faceZ(x, y),
      dx = (faceZ(x + E, y) - faceZ(x - E, y)) / (2 * E);
    return V(x, y, z).addScaledVector(V(-dx, 0, 1).normalize(), o);
  }; // out to the front only: the groove between the lips would make the line wavy

// kinds: 4 the line, 5 the shade under the lower lip, 6 the hollow, 7 teeth, 8 tongue, 9 the tongue outside, 10 its outline
function parts(m) {
  const W = m.half,
    arch = (x) => Math.max(0, 1 - (x / W) ** 2) ** ARCH,
    ajar = Math.min(1, (m.up + m.down) / 0.02),
    line = (x) =>
      m.y +
      m.bow * x * x -
      FLAT *
        (1 - ajar) /* open, its upper edge is one plain curve: a wave in it looked like a snarl */ *
        x ** 4 *
        Math.min(1, Math.max(0, m.bow / 2.6)) +
      m.tilt * Math.max(0, x),
    top = (x) => line(x) + m.up * arch(x),
    low = (x) => line(x) - m.down * arch(x),
    open = Math.min(1, (m.up + m.down) / 0.05);
  const set = (x, y, o, k) => {
    const p = on(x + m.side, y, o);
    p.aux = [x, k, 0, 2];
    return p;
  };
  // a stroke that swells and dies away: a flat band with a little thickness
  const band = (f, a, b, w, o, thick, k, n = 36) => ({
    rows: n,
    cols: 4,
    at: (v, u) => {
      const x = a + (b - a) * v,
        c = Math.round(u * 4) % 4,
        d = Math.max(3e-4, w(v) / 2),
        s = (f(x + E) - f(x - E)) / (2 * E),
        l = Math.hypot(1, s),
        g = c === 0 || c === 3 ? 1 : -1;
      return set(x - (s / l) * d * g, f(x) + (d / l) * g, o - (c > 1 ? thick : 0), k);
    },
  });
  const fill = (rows, cols, k, f) => ({
      rows,
      cols,
      open: true,
      at: (v, u) => {
        const [x, y, o] = f(v, u);
        return set(x, y, o, k);
      },
    }),
    sin = (t, e) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) ** e;
  // the tongue: out over the lower lip, down and a little forward, round at its end
  const T = m.tongue,
    long = 0.105 * T,
    wide = Math.min(0.047, W * 0.8),
    lick = (grow, k, o) => ({
      rows: 18,
      cols: 16,
      at: (v, u) => {
        const a = u * TAU,
          from = Math.min(0.03, 0.75 * (m.up + m.down)) /* how far inside it begins: behind the lower lip, under the upper */,
          d = v * (long + from + grow),
          r = Math.max(0, d - from - long + wide),
          w = T < 0.02 ? 0 : (r > 0 ? Math.sqrt(Math.max(0, 1 - (r / (wide + grow)) ** 2)) : 1) * (wide + grow) * (v === 0 ? 0.9 : 1),
          x = Math.cos(a) * w,
          y = low(0) + from - d,
          out = smooth(0, from + 0.002, d),
          p = set(
            x,
            T < 0.02 ? low(0) : y,
            T < 0.02
              ? -0.03
              : -0.03 +
                  0.068 * out /* well over the line of the lip */ +
                  0.03 * T * smooth(0.02, 0.12, d) +
                  Math.sin(a) * 0.011 * (w ? 1 : 0) -
                  0.006 * Math.exp(-((x / 0.008) ** 2)) * (Math.sin(a) > 0 ? 1 : 0) +
                  o,
            k,
          );
        return p;
      },
    });
  return [
    band(
      top,
      -W,
      W,
      (t) => (0.0102 - 0.0026 * open) * sin(t, 0.62 + 0.5 * open) /* open, the line dies away softly at the corners */,
      0.009,
      0.014,
      4,
    ),
    band(low, -W, W, (t) => 0.0078 * open * sin(t, 0.5), 0.004 + 0.006 * open, 0.014, 4),
    band(
      () => m.y - 0.042 - 0.8 * m.down - 0.02 * T,
      -0.026,
      0.03,
      (t) => 0.01 * sin(t, 0.6) * (1 - T),
      0.0035,
      0.01,
      5,
      16,
    ),
    fill(14, 24, 6, (v, u) => {
      const x = (u * 2 - 1) * W * 1.03,
        a = top(x) + 0.004,
        b = low(x) - 0.004;
      return [x, a + (b - a) * v, -0.006 - 0.11 * Math.sqrt(Math.max(0, 1 - (x / W) ** 2) * sin(v, 1))];
    }),
    fill(4, 20, 7, (v, u) => {
      const x = (u * 2 - 1) * W * 0.7,
        a = top(x) + 0.004;
      return [x, a + (-0.004 - 0.024 * Math.min(1, m.up / 0.014) * open * arch(x * 1.2)) * v, -0.016 - 0.02 * v];
    }),
    fill(8, 20, 8, (v, u) => {
      const w = W * 0.63,
        x = (u * 2 - 1) * w,
        a = low(x) - 0.004;
      return [x, a + (0.004 + 0.5 * m.down * Math.sqrt(Math.max(0, 1 - (x / w) ** 2))) * v, -0.02 - 0.05 * v];
    }),
    lick(0.0075, 10, -0.01),
    lick(0, 9, 0),
  ];
}
// gives the shape and the way to change it: move(measures) writes new places into it
export function createMouth() {
  const now = { ...SHAPE },
    list = parts(now),
    geo = merge(list.map((p) => sheet(p.rows, p.cols, p.at, { closed: !p.open }))),
    at = geo.attributes.position;
  at.setUsage(THREE.DynamicDrawUsage);
  let last = '';
  return {
    geo,
    now,
    move(m) {
      Object.assign(now, m);
      const key = Object.values(now)
        .map((v) => v.toFixed(4))
        .join();
      if (key === last) return;
      last = key;
      let i = 0;
      for (const p of parts(now))
        for (let j = 0; j <= p.rows; j++)
          for (let c = 0; c <= p.cols; c++) {
            const q = p.at(j / p.rows, c / p.cols);
            at.setXYZ(i++, q.x, q.y, q.z);
          }
      at.needsUpdate = true;
    },
  };
}
