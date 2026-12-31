// The iris: the parts of a real one (dark ring at the rim, rays, collar round the pupil, light that gathers at the bottom), each drawn as a few flat shapes with clean edges. Hundreds of fine fibres and soft glows were tried and were too realistic for a drawn face.
import { CLAUDE, VESPER } from './who.js';
import * as VESPERS from './vesper/gaze.js';
import { paintGaze, paintLights, paintNight } from './claude/gaze.js';
export const RX = VESPER ? 0.124 : CLAUDE ? 0.164 : 0.142,
  RY = VESPER ? 0.148 : CLAUDE ? 0.176 : 0.152; // large and calm under the lid: seen whole, with white all round, she stares
const on = (a, r) => [Math.cos(a) * RX * r, Math.sin(a) * RY * r],
  TAU = Math.PI * 2;
const oval = (g, k, x = 0, y = 0, kx = k, e = 2.3) => {
  if (VESPER) {
    /* upright sides and firm shoulders, no egg */ g.beginPath();
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * TAU,
        c = Math.cos(a),
        s = Math.sin(a);
      g.lineTo(x + Math.sign(c) * Math.abs(c) ** (2 / e) * RX * kx, y + Math.sign(s) * Math.abs(s) ** (2 / e) * RY * k);
    }
    g.closePath();
    return;
  }
  g.beginPath();
  g.ellipse(x, y, RX * kx, RY * k, 0, 0, 7);
};
export function paintIris(g) {
  if (VESPER) return VESPERS.paintGaze({ g, RX, RY, oval, on });
  if (CLAUDE) return paintGaze({ g, RX, RY, oval, on });
  // one clean pointed shape along a ray: wide in the middle, sharp at both ends
  const ray = (a, r0, r1, b, color, belly = 0.62) => {
    const m = r0 + (r1 - r0) * belly;
    g.beginPath();
    g.moveTo(...on(a, r0));
    g.quadraticCurveTo(...on(a - b, m), ...on(a, r1));
    g.quadraticCurveTo(...on(a + b, m), ...on(a, r0));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  // a ring whose edge is cut into even points
  const star = (n, k, d, color, turn = 0) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) g.lineTo(...on(turn + (i / (n * 2)) * TAU, i % 2 ? k : k + d * (i % 4 ? 0.62 : 1)));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  oval(g, 1);
  g.fillStyle = '#0a2f33';
  g.fill();
  g.save();
  oval(g, 0.915, 0, 0.002, 0.89);
  g.clip();
  const l = g.createLinearGradient(0, 0.05, 0, -RY);
  l.addColorStop(0, '#1d8f6e');
  l.addColorStop(0.45, '#3fb878');
  l.addColorStop(0.8, '#8edc78');
  l.addColorStop(1, '#c3ef8c');
  g.fillStyle = l;
  g.fillRect(-1, -1, 2, 2);
  // the rim turns in: a second, thinner band; then rays from the rim inward and from the collar outward, long beside short
  g.beginPath();
  g.ellipse(0, 0, RX, RY, 0, 0, 7);
  g.ellipse(0, 0.006, RX * 0.79, RY * 0.8, 0, 0, 7);
  g.fillStyle = '#17785fb8';
  g.fill('evenodd');
  for (let i = 0; i < 28; i++) ray((i / 28) * TAU + 0.05, [0.6, 0.7, 0.66, 0.72][i % 4], 1, 0.075, '#17785fc8', 0.8);
  for (let i = 0; i < 20; i++) ray((i / 20) * TAU, 0.36, [0.8, 0.64, 0.74, 0.6][i % 4], [0.07, 0.05][i % 2], i % 2 ? '#a9eb93b0' : '#cdf7a0d0', 0.45);
  for (let i = 0; i < 9; i++) ray(Math.PI * (1.17 + 0.66 * (i / 8)), 0.55, [0.9, 0.78][i % 2], 0.055, '#f3ffc6e0', 0.55);
  star(20, 0.42, 0.08, '#d9ea74', 0.03);
  star(20, 0.375, 0.05, '#93b43c', 0.03);
  // the crescent of light at the bottom
  g.save();
  g.beginPath();
  g.ellipse(0, 0, RX * 0.84, RY * 0.875, 0, 0, 7);
  g.ellipse(0, 0.02, RX * 0.84, RY * 0.84, 0, 0, 7);
  g.clip('evenodd');
  g.beginPath();
  g.ellipse(0.01, -RY * 0.86, RX * 0.6, RY * 0.22, 0, 0, 7);
  g.fillStyle = '#f7ffd6';
  g.fill();
  g.restore();
  // the shade of the lid: two flat steps, the lower one in points that follow the rays
  g.beginPath();
  g.moveTo(-1, 1);
  g.lineTo(-RX * 1.05, 0.03);
  const n = 14;
  for (let i = 0; i <= n; i++)
    g.lineTo(-RX * 1.05 + (RX * 2.1 * i) / n, 0.03 + 0.5 * ((i / n) * 2 - 1) ** 2 * 0.03 - (i % 2 ? (i % 4 === 1 ? 0.034 : 0.022) : 0));
  g.lineTo(1, 1);
  g.closePath();
  g.fillStyle = '#0b464ad8';
  g.fill();
  g.beginPath();
  g.ellipse(0, RY * 1.12, RX * 1.3, RY * 0.72, 0, 0, 7);
  g.fillStyle = '#062a2f';
  g.fill();
  for (let i = 0; i < 7; i++) ray(Math.PI * (0.2 + (0.6 * i) / 6), 0.46, i % 2 ? 0.66 : 0.8, 0.05, '#2c9a8468', 0.5);
  g.restore();
}
// the pupil lies deeper than the iris: its own picture, looked at further back
export function paintPupil(g) {
  if (VESPER) return VESPERS.paintNight(g, oval);
  if (CLAUDE) return paintNight(g, oval); // her burst is reckoned (claude/gaze.js), because it moves
  oval(g, 0.345, 0, 0, 0.29);
  g.fillStyle = '#041518';
  g.fill();
  g.beginPath();
  g.ellipse(0, -RY * 0.17, RX * 0.17, RY * 0.12, 0, 0, 7);
  g.fillStyle = '#17594f';
  g.fill();
}
// on the cornea: the window with its bar, softly bent; the cool sky across the top; a small second light and a spark below
export function paintShine(g) {
  if (VESPER) return VESPERS.paintLights(g, RX, RY);
  if (CLAUDE) return paintLights(g, RX, RY);
  g.save();
  oval(g, 0.9);
  g.clip();
  g.beginPath();
  g.ellipse(0.05, 0.088, RX * 0.42, RY * 0.17, -0.25, 0, 7);
  g.fillStyle = '#6fd0be88';
  g.fill();
  g.restore();
  const pane = (x, y, w, h, q) => {
    g.beginPath();
    g.moveTo(x - w / 2 + 0.006, y + h / 2);
    g.quadraticCurveTo(x, y + h / 2 + 0.006, x + w / 2 + 0.008, y + h / 2 - 0.004);
    g.quadraticCurveTo(x + w / 2 + 0.005, y, x + w / 2, y - h / 2 - 0.002);
    g.quadraticCurveTo(x, y - h / 2 - 0.007, x - w / 2 - 0.002, y - h / 2 + 0.003);
    g.quadraticCurveTo(x - w / 2 - 0.002, y, x - w / 2 + 0.006, y + h / 2);
    g.closePath();
    g.fillStyle = q;
    g.fill();
  };
  pane(-0.06, 0.05, 0.045, 0.05, '#ffffff');
  pane(-0.0245, 0.058, 0.0095, 0.034, '#ffffffe8');
  for (const [x, y, k] of [
    [0.064, -0.05, 0.0135],
    [0.043, -0.079, 0.0065],
  ]) {
    g.beginPath();
    g.ellipse(x, y, k, k * 1.08, 0, 0, 7);
    g.fillStyle = '#ffffff';
    g.fill();
  }
}
