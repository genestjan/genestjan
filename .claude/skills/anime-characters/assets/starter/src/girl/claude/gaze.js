// Claude's eyes. They are not Clover's in another colour: wine at the top and a hot glow at the bottom, two bright rings in each other that hold one fast, a small heart where others have a round light; the pupil is Claude's burst, and it lives.
// From near by she is at work (reel.js): ray after ray draws in, the heart of the burst swells, and out of it a dusk opens in which the words roll. Going away again it runs the other way. All of it hangs on one number, work: 0 the burst, 1 the words.
import { abs, atan, cos, floor, float, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { MANY } from './reel.js';
import { clamp } from '../build.js';
const TAU = Math.PI * 2;
export const WORK = { near: 4.25, far: 4.8, there: 1.25, back: 1.1 }; // how much of her fills the picture as it begins and as it ends (apart, or it would flicker on the edge), and how many seconds it takes
// turned: one has gone once round her, then her eyes change too, from further off. away: her face is not seen, so that it begins anew as it comes back
export function toWork(U, dt, view, still, { turned = false, away = false } = {}) {
  const busy = !away && (turned || (U.work.goal ? view < WORK.far : view < WORK.near));
  U.work.goal = busy && U.sign.value.x < 0.02;
  const v = U.work.value;
  U.work.value = away ? 0 : still ? +U.work.goal : clamp(v + (U.work.goal ? dt / WORK.there : -dt / WORK.back));
}
// The words come with the drums: with every stroke the next one springs to the front, the harder the stroke the further. Two strokes right behind each other are one; where the drums are silent they go on in eighths of the song (92 beats a minute). U.word: which word and how far it is with its little act (reel.js), and how hard
const EIGHTH = 60 / 92 / 2,
  beat = new WeakMap();
export function toBeat(U, dt, song) {
  const o = beat.get(U) ?? beat.set(U, { n: MANY, t: 0, last: 0, hit: 1 }).get(U),
    hop = song?.hop;
  o.t += dt;
  const struck = hop && hop.n !== o.last && o.t > 0.17;
  if (struck || o.t > (hop ? EIGHTH * 2.2 : EIGHTH)) {
    o.hit = struck ? 0.75 + 0.5 * clamp(hop.hard ?? 0.6) : 0.85;
    o.n = o.n + 1 >= MANY * 2 ? MANY : o.n + 1;
    o.t = struck ? Math.min(hop.land, 0.05) : 0;
    if (hop) o.last = hop.n;
  }
  U.word.value.set(o.n + Math.min(o.t / EIGHTH, 0.999), o.hit);
}

export function paintGaze({ g, RX, RY, oval, on }) {
  const ray = (a, r0, r1, b, color, belly = 0.6) => {
      const m = r0 + (r1 - r0) * belly;
      g.beginPath();
      g.moveTo(...on(a, r0));
      g.quadraticCurveTo(...on(a - b, m), ...on(a, r1));
      g.quadraticCurveTo(...on(a + b, m), ...on(a, r0));
      g.closePath();
      g.fillStyle = color;
      g.fill();
    },
    ring = (r, w, color) => {
      g.beginPath();
      g.ellipse(0, 0, RX * (r + w), RY * (r + w), 0, 0, 7);
      g.ellipse(0, 0, RX * (r - w), RY * (r - w), 0, 0, 7);
      g.fillStyle = color;
      g.fill('evenodd');
    };
  oval(g, 1);
  g.fillStyle = '#3f0d22';
  g.fill();
  g.save();
  oval(g, 0.92, 0, 0.002, 0.9);
  g.clip();
  const l = g.createLinearGradient(0, RY * 0.5, 0, -RY);
  l.addColorStop(0, '#7a1430');
  l.addColorStop(0.3, '#c7263f');
  l.addColorStop(0.58, '#f2543a');
  l.addColorStop(0.82, '#ff9546');
  l.addColorStop(1, '#ffd685');
  g.fillStyle = l;
  g.fillRect(-1, -1, 2, 2);
  // outside the rings short dark strokes from the rim, inside fine bright ones: few of them, the rings are what counts
  for (let i = 0; i < 36; i++) ray((i / 36) * TAU, [0.8, 0.85, 0.82, 0.87][i % 4], 1.02, 0.05, '#5e1028c0', 0.9);
  for (let i = 0; i < 24; i++) ray(((i + 0.5) / 24) * TAU, 0.45, i % 2 ? 0.66 : 0.6, 0.05, i % 2 ? '#ffc98ab0' : '#ff9f7ab0', 0.3);
  ring(0.755, 0.022, '#7f1632c8');
  ring(0.72, 0.017, '#ffc48c');
  ring(0.565, 0.013, '#ff9a78');
  g.beginPath();
  g.ellipse(0, 0, RX * 0.87, RY * 0.89, 0, 0, 7);
  g.ellipse(0, 0.026, RX * 0.87, RY * 0.86, 0, 0, 7);
  g.save();
  g.clip('evenodd');
  g.beginPath();
  g.ellipse(0.004, -RY * 0.86, RX * 0.62, RY * 0.24, 0, 0, 7);
  g.fillStyle = '#fff1cf';
  g.fill();
  g.restore();
  // the shade of the lid lies deep on her: that is where the look comes from
  g.beginPath();
  g.moveTo(-1, 1);
  g.lineTo(-RX * 1.05, 0.03);
  const n = 14;
  for (let i = 0; i <= n; i++)
    g.lineTo(-RX * 1.05 + (RX * 2.1 * i) / n, 0.034 + 0.015 * ((i / n) * 2 - 1) ** 2 - (i % 2 ? (i % 4 === 1 ? 0.026 : 0.015) : 0));
  g.lineTo(1, 1);
  g.closePath();
  g.fillStyle = '#5a1029cc';
  g.fill();
  g.beginPath();
  g.ellipse(0, RY * 1.1, RX * 1.3, RY * 0.68, 0, 0, 7);
  g.fillStyle = '#3f0d22';
  g.fill();
  g.restore();
}
export const paintNight = (g, oval) => {
  oval(g, 0.46, 0, 0, 0.46);
  g.fillStyle = '#ffb27c';
  g.fill();
  oval(g, 0.435, 0, 0, 0.435);
  g.fillStyle = '#2b0a1b';
  g.fill();
};
export function paintLights(g, RX, RY) {
  g.save();
  g.beginPath();
  g.ellipse(0.045, 0.094, RX * 0.4, RY * 0.13, -0.25, 0, 7);
  g.fillStyle = '#ff9aa070';
  g.fill();
  g.restore();
  g.beginPath();
  g.moveTo(-0.076, 0.076);
  g.quadraticCurveTo(-0.055, 0.083, -0.036, 0.074);
  g.quadraticCurveTo(-0.031, 0.054, -0.037, 0.036);
  g.quadraticCurveTo(-0.057, 0.03, -0.08, 0.038);
  g.quadraticCurveTo(-0.083, 0.057, -0.076, 0.076);
  g.fillStyle = '#fffaf2';
  g.fill();
  g.save();
  g.translate(0.066, -0.062);
  g.rotate(0.22);
  g.scale(0.0265, 0.0265);
  g.beginPath();
  g.moveTo(0, -0.95);
  g.bezierCurveTo(-0.5, -0.5, -1.15, 0.0, -0.95, 0.52);
  g.bezierCurveTo(-0.75, 1.0, -0.15, 0.9, 0, 0.42);
  g.bezierCurveTo(0.15, 0.9, 0.75, 1.0, 0.95, 0.52);
  g.bezierCurveTo(1.15, 0.0, 0.5, -0.5, 0, -0.95);
  g.fillStyle = '#fffaf2';
  g.fill();
  g.restore();
}

// Claude's spark as one draws it by hand: twelve rays, none like the other. a: which way (turned by a little from where a wheel would have it), l: how long, w: how broad at its end, s: how slantwise it is cut off
export const SPARK = [
  [-0.04, 1, 0.082, 0.1],
  [0.46, 0.87, 0.07, -0.16],
  [1.0, 1.04, 0.088, 0.12],
  [1.5, 0.84, 0.066, 0.05],
  [2.0, 0.97, 0.084, -0.12],
  [2.62, 0.9, 0.074, 0.16],
  [3.08, 1.02, 0.08, -0.06],
  [3.62, 0.83, 0.068, 0.14],
  [4.16, 0.99, 0.09, -0.14],
  [4.66, 0.88, 0.07, 0.08],
  [5.17, 1.05, 0.084, -0.1],
  [5.74, 0.86, 0.074, 0.13],
];
// g: a place, measured from its middle; R: how long its rays are; long(k): how far ray k is out just now (1: all of it); fat: broader or finer. Back come e, how far inside it the place lies (under 0: outside), and h, how far out along its ray
export function spark(g, R, long, fat = 1) {
  const e = float(-1).toVar(),
    h = float(0).toVar();
  for (const [k, [a, l, w, s]] of SPARK.entries()) {
    const out = long(k).toVar(),
      y = g.x
        .mul(Math.sin(a))
        .add(g.y.mul(Math.cos(a)))
        .toVar(),
      x = g.x
        .mul(Math.cos(a))
        .sub(g.y.mul(Math.sin(a)))
        .toVar(),
      len = out.mul(l).mul(R).max(1e-5).toVar(),
      v = y.div(len).clamp(0, 1),
      hw = smoothstep(0, 0.9, v).mul(0.42).add(0.58).mul(w).mul(fat).mul(R).mul(out.min(1).mul(0.3).add(0.7)),
      ea = hw.sub(abs(x)).toVar(),
      eb = len
        .sub(y)
        .add(x.mul(s * 2))
        .toVar(),
      round = hw.mul(0.45),
      c = min(ea, eb).sub(
        max(round.sub(ea), 0)
          .mul(max(round.sub(eb), 0))
          .div(round.max(1e-6)),
      ),
      in1 = mix(float(-1), c, step(0, y).mul(step(0.04, out))).toVar();
    h.assign(mix(h, y.div(len), step(e, in1)));
    e.assign(max(e, in1));
  }
  return { e, h };
}
// How her spark lives: each ray grows and shrinks in its own time, a slow wave goes round, and every few seconds all of it draws itself in, one ray after the other, and springs open again, like something that is thinking
export const lives = (t) => (k) => {
  const own = fractOf(Math.sin((k + 1) * 12.9898) * 43758.5),
    at = fract(t.div(4.6).sub(k * 0.013))
      .mul(4.6)
      .toVar(),
    u = at.sub(0.42).max(0).toVar(),
    dip = mix(
      smoothstep(0, 0.42, at),
      u
        .mul(-6)
        .exp()
        .mul(cos(u.mul(11))),
      step(0.42, at),
    );
  return sin(t.mul(1.2 + own))
    .mul(0.05)
    .add(sin(t.mul(1.5).sub((k / 12) * TAU)).mul(0.06))
    .add(0.95)
    .sub(dip.mul(0.42));
};
const fractOf = (x) => x - Math.floor(x);
// The spark in her pupil. g: a place in units of the head; gone: 0 it stands, 1 all of it has drawn in; cone: the bass
export function burst(g, { t, R, gone, cone, over, col }) {
  const turn = sin(t.mul(0.23)).mul(0.16).toVar(),
    q = vec2(g.x.mul(cos(turn)).sub(g.y.mul(sin(turn))), g.x.mul(sin(turn)).add(g.y.mul(cos(turn)))).toVar(),
    l = length(g).toVar(),
    alive = lives(t);
  const { e, h } = spark(q, R, (k) => {
    const o = gone
      .mul(1.55)
      .sub((k / 12) * 1.1)
      .div(0.45)
      .clamp(0, 1)
      .toVar();
    return alive(k)
      .add(cone.mul(0.1))
      .mul(
        float(1)
          .sub(o.mul(o).mul(o.mul(2.6).sub(1.6)))
          .max(0),
      );
  });
  // terracotta, lighter toward its heart; now and then light runs out along the rays
  const c = mix(col('#ffc79c'), col('#f0845a'), smoothstep(0.08, 0.62, h)).toVar();
  c.assign(mix(c, col('#ffe9cf'), smoothstep(0.16, 0, abs(h.sub(fract(t.mul(0.42)).mul(2.6)))).mul(0.6)));
  c.mulAssign(cone.max(0).mul(0.22).add(1));
  const home = smoothstep(0.55, 0.95, gone),
    core = l
      .sub(R * 0.1)
      .sub(home.mul(R * 0.24))
      .sub(cone.mul(R * 0.03))
      .toVar(),
    pulse = sin(t.mul(2.4)).mul(0.5).add(0.5),
    heart = mix(col('#ffc79c'), mix(mix(col('#ff7a3d'), col('#ff5470'), pulse), col('#ffd08a'), over(core.negate().sub(R * 0.07))), home).toVar();
  return { ray: over(e), colour: c, core: over(core.negate()), heart };
}
// The colour of the words. The others wait dim; the one in front is honey that turns to rose from left to right, and its own gleam runs through it once, slantwise, a white edge with a warm trail: where it has passed, the letters stay brighter
export const waiting = (q, w, col) => mix(col('#d9586a'), col('#f08a5c'), w.mid).mul(smoothstep(3, 1.2, abs(w.row)).mul(0.35).add(0.4));
export function speaking(w, col) {
  const run = w.gleam.mul(3).sub(1.5),
    s = w.along.add(sin(w.along.mul(3)).mul(0.03)),
    past = run.sub(s),
    edge = smoothstep(0.2, 0.02, abs(past)),
    trail = smoothstep(0.95, 0.05, past).mul(step(0, past)),
    base = mix(
      mix(col('#ffb563'), col('#ff8296'), s.mul(0.5).add(0.5)),
      mix(col('#fff0cc'), col('#ffd9b0'), s.mul(0.5).add(0.5)),
      smoothstep(-0.1, 0.25, past),
    );
  return mix(mix(base, col('#fff6da'), trail.mul(0.7)), vec3(1.28, 1.2, 1.06), edge);
}
