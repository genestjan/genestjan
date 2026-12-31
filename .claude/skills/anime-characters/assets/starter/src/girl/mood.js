// Small acts of her face and her head: mood.play(name) starts one, or she does it by herself, it plays once and she is herself again. Her hands stay out of it: raised to a sign or to her cheek they never looked good enough.
// An act only says where everything should be at a moment. Every part gets there by itself, as a weight on a spring: it starts softly, goes a touch too far and comes back. The order makes it alive: a small move the other way first, then the eyes, the mouth, the head; the blush comes slowest. Nothing starts or ends together and nothing is held quite still. Straight lines and even waves looked like a machine.
import { SHAPE } from './mouth.js';
import { SHAPES } from './arm.js';
import { V, clamp, lerp, smooth } from './build.js';
import { REST } from './cloth.js';
import { VESPER } from './who.js';
import { ACTS as HERS, FACES as OFTEN, FEELS, HIP } from './vesper/moods.js';

// left, right: how far her eyes are shut (under 0: wide open); glad: shut in a laugh; blush; x, y, z: her head turned to her left, up, leant; gx, gy: where her eyes go; pupil: how wide; bob: her shoulders; puff: her cheeks full of air; the rest are the measures of her mouth (mouth.js, SHAPE)
const CALM = {
  left: VESPER ? 0.07 : 0,
  right: VESPER ? 0.07 : 0,
  glad: 0,
  blush: 0,
  x: 0,
  y: 0,
  z: 0,
  gx: 0,
  gy: 0,
  pupil: 1,
  bob: 0,
  puff: 0,
  bow: SHAPE.bow,
  tilt: SHAPE.tilt,
  half: SHAPE.half,
  up: 0,
  down: 0,
  tongue: 0,
  side: 0,
};
// [how quick, how damped] (1 = no swing, 0.4 = goes over and back twice); what is not named here only runs after
const SPRING = {
    x: [11, 0.5],
    y: [12, 0.46],
    z: [9.5, 0.42],
    left: [30, 0.82],
    right: [30, 0.82],
    puff: [15, 0.4],
    bob: [17, 0.42],
    down: [23, 0.52],
    up: [23, 0.6],
    half: [22, 0.5],
    bow: [20, 0.6],
    tongue: [19, 0.5],
    side: [16, 0.5],
  },
  PACE = { glad: 16, gx: 24, gy: 24, blush: 4.5, pupil: 9 };
// a value that is on from a to b, comes within `i` seconds and goes within `o`
const held = (t, a, b, i = 0.1, o = i * 1.6) => smooth(a, a + i, t) * smooth(b, b - o, t),
  sin = Math.sin,
  blink = (t, a, long = 0.15) => smooth(a, a + long * 0.4, t) * smooth(a + long * 1.4, a + long * 0.6, t);
// one burst of a laugh after the other, each weaker and a little later than the last
const bursts = (t, from, list) => {
  let v = 0,
    at = from;
  for (const [gap, k] of list) {
    at += gap;
    const q = t - at;
    if (q > 0) v = Math.max(v, k * smooth(0, 0.045, q) * Math.exp(-q * 8));
  }
  return v;
};

// What goes over her face while the clover is open in her eyes: small, and another one every time. s: how far it is open, t: seconds since
const FEELINGS = VESPER
  ? FEELS({ held, sin, lerp })
  : [
      (s, t) => ({
        bow: 1.7,
        tilt: 0,
        half: 0.058,
        up: 0,
        down: 0.024 + 0.003 * sin(t * 2),
        blush: 0.5,
        z: 0.075,
        y: 0.03,
        pupil: 1.12,
        left: 0.1,
        right: 0.1,
        glad: 0.5,
        bob: 0.8 * held(t, 0.1, 0.6, 0.15),
      }), // delighted, her lips part a little: a wide, sharp laugh was too hard for it
      (s, t) => ({
        bow: 0.4,
        tilt: 0,
        half: 0.045,
        up: 0.02,
        down: 0.044 + 0.002 * sin(t * 2.6),
        left: -0.18,
        right: -0.18,
        pupil: 1.2,
        y: 0.055,
        blush: 0.25,
        x: 0.03 * sin(t * 0.9),
        bob: 1.4 * held(t, 0.05, 0.7, 0.12),
      }), // amazed: a small round mouth
      (s, t) => ({
        bow: 2.3,
        half: 0.078,
        tilt: 0.055,
        left: 0.24,
        right: 0.14,
        glad: 0.85,
        z: -0.085,
        x: 0.05,
        blush: 0.3,
        side: 0.004 * sin(t * 2.4),
      }), // she knows something: one corner of her mouth goes up
      (s, t) => ({ bow: 2.8, half: 0.064, left: 0.2, right: 0.2, glad: 1, z: 0.06, x: -0.07, y: -0.045, blush: 1, side: 0.003 * sin(t * 2) }), // moved, she grows warm
      (s, t) => {
        const o = held(t, 0, 1.7, 0.08, 0.7),
          j = held(t, 0.05, 0.55, 0.07, 0.35);
        return {
          bow: lerp(1.7, 0.5, o),
          tilt: 0,
          half: lerp(0.06, 0.054, o),
          up: lerp(0, 0.03, o),
          down: lerp(0.024, 0.06, o) + 0.002 * sin(t * 3),
          left: lerp(0.08, -0.32, o),
          right: lerp(0.08, -0.32, o),
          glad: 0.7,
          pupil: lerp(1.14, 0.82, o),
          y: 0.09 * j + 0.03,
          z: 0.06 * (1 - o),
          blush: 0.25 + 0.4 * (1 - o),
          bob: 2.6 * j,
        };
      }, // her song bursts in: she starts, her mouth falls open round, and it turns into a small smile
    ];

// long: seconds; at(t): what differs from calm; fx: [when, which drawing, where on the picture from the middle of her face (right, up), size, more (fx.js, pop)]
export const MOODS = VESPER
  ? HERS({ held, sin, blink, lerp, smooth, bursts, SHAPE })
  : [
      {
        id: 'wink',
        name: 'Wink',
        long: 3.3,
        at: (t) => {
          const wind = held(t, 0, 0.3, 0.12),
            k = held(t, 0.26, 1.72, 0.13, 0.26),
            s = held(t, 0.24, 2.75, 0.16, 0.45),
            after = held(t, 1.62, 2.1, 0.16, 0.24); // first both eyes open a little and her head dips the other way; then one shuts, stays, and opens again without haste
          return {
            right: Math.max(1.06 * k, blink(t, 2.5)) - 0.12 * wind - 0.14 * after * (1 - k),
            left: Math.max(0.2 * k, blink(t, 2.5)) - 0.14 * wind - 0.1 * after,
            glad: 0.6,
            y: -0.07 * wind + 0.04 * s,
            z: -0.05 * wind + 0.13 * s + 0.014 * sin(t * 3) * s,
            x: -0.04 * wind + 0.06 * s,
            bob: 0.9 * held(t, 0.26, 0.5, 0.06),
            bow: lerp(2.6, 4.4, s),
            half: 0.088 + 0.016 * s,
            tilt: 0.03 + 0.09 * k,
            down: 0.028 * s * (0.5 + 0.5 * k),
            blush: 0.45 * s,
          };
        },
        fx: [
          [0.42, 'spark', -1.25, 0.5, 0.46, { from: [-0.31, -0.1], long: 6 }],
          [0.5, 'clover', -1.55, 0.02, 0.24, { from: [-0.33, -0.14], long: 8 }],
          [0.58, 'spark', -1.0, 0.98, 0.22, { from: [-0.3, -0.08], long: 5 }],
        ],
      },
      {
        id: 'tongue',
        name: 'Tongue',
        long: 3.4,
        at: (t) => {
          const s = held(t, 0.2, 2.85, 0.16, 0.4),
            eyes = Math.max(blink(t, 0.04), held(t, 0.34, 2.3, 0.1, 0.22)),
            sway = t > 0.8 ? sin((t - 0.8) * 6.4) * Math.exp(-(t - 0.8) * 0.8) * smooth(2.8, 2.2, t) : 0,
            knock = blink(t, 0.72, 0.3) + 0.9 * blink(t, 1.16, 0.3) + 0.6 * blink(t, 1.75, 0.34); // small nods
          return {
            left: Math.max(eyes, blink(t, 2.75)),
            right: Math.max(eyes, blink(t, 2.75)),
            glad: smooth(0.22, 0.32, t) * smooth(2.55, 2.4, t),
            z: 0.1 * s + 0.09 * sway,
            x: 0.035 * sway + 0.03 * s,
            y: -0.05 * held(t, 0, 0.24, 0.1) + 0.025 * s - 0.03 * knock,
            bow: lerp(2.6, 3.2, s),
            half: 0.088 + 0.012 * s,
            tilt: 0.03 + 0.03 * s,
            up: 0.004 * s,
            down: 0.046 * s,
            tongue: 0.86 * held(t, 0.4, 2.35, 0.13, 0.2) * (1 + 0.1 * sway),
            side: 0.006 * s,
            blush: 0.8 * s,
          };
        },
        fx: [
          [0.8, 'spark', -1.75, 0.35, 0.3],
          [1.24, 'spark', -1.6, 0.75, 0.22],
          [1.6, 'heart', 1.75, 0.45, 0.26],
        ],
      },
      {
        id: 'laugh',
        name: 'Laugh',
        long: 3.9,
        at: (t) => {
          const s = held(t, 0.2, 3.15, 0.14, 0.5),
            h = bursts(t, 0.26, [
              [0, 1],
              [0.19, 0.9],
              [0.19, 0.95],
              [0.2, 0.8],
              [0.21, 0.6],
              [0.52, 1],
              [0.2, 0.85],
              [0.22, 0.65],
              [0.25, 0.45],
              [0.3, 0.25],
            ]),
            air = held(t, 0, 0.27, 0.12) + 0.8 * held(t, 1.2, 1.56, 0.12),
            eyes = held(t, 0.24, 2.75, 0.1, 0.35),
            wide = s * smooth(3.0, 2.5, t); // she draws breath, throws her head back, shakes, draws breath once more, and it dies away
          return {
            left: Math.max(eyes, blink(t, 3.2)),
            right: Math.max(eyes, blink(t, 3.2)),
            glad: 1,
            y: -0.05 * air + 0.075 * held(t, 0.26, 0.95, 0.1, 0.3) - 0.055 * held(t, 1.1, 2.9, 0.3, 0.5) + 0.05 * h,
            z: 0.075 * s + 0.035 * sin(t * 2.6) * s,
            x: 0.05 * s,
            bob: 2.3 * h + 1.8 * air,
            bow: lerp(2.6, 1.6, wide),
            half: 0.088 + 0.042 * s,
            tilt: 0.03 * (1 - wide),
            up: 0.014 * wide,
            down: (0.08 + 0.036 * h) * wide - 0.024 * air * wide + 0.014 * s,
            blush: 0.65 * s,
          };
        },
        fx: [
          [0.36, 'note', 1.4, 0.6, 0.3],
          [1.0, 'note', 1.6, 0.05, 0.24],
          [1.75, 'clover', -1.5, 0.6, 0.26],
        ],
      },
      {
        id: 'shy',
        name: 'Shy',
        long: 4.0,
        at: (t) => {
          const s = held(t, 0.05, 3.45, 0.3, 0.55),
            look = held(t, 1.75, 2.5, 0.14, 0.2),
            flutter = blink(t, 0.5) + blink(t, 1.6) + blink(t, 2.6) + 0.9 * blink(t, 2.86);
          return {
            left: Math.max(0.34 * s * (1 - 0.6 * look), flutter),
            right: Math.max(0.34 * s * (1 - 0.6 * look), flutter),
            glad: 1 /* her lids sink at the outer corners, or it is a glare */,
            x: (-0.23 + 0.09 * look) * s,
            y: (-0.13 + 0.05 * look) * s,
            z: (-0.06 + 0.02 * sin(t * 2.2)) * s,
            gx: lerp(-0.045, 0.034, look) * s,
            gy: lerp(-0.016, 0.01, look) * s,
            bob: 1.2 * held(t, 0.1, 0.5, 0.1),
            bow: lerp(2.6, 5.5, s) + 1.2 * look,
            half: 0.088 - 0.032 * s,
            side: 0.004 * sin(t * 3) * s,
            blush: 1.1 * s,
          };
        },
        fx: [
          [0.6, 'heart', 1.4, 0.55, 0.28],
          [1.8, 'heart', 1.55, 0.1, 0.2],
        ],
      },
      {
        id: 'surprise',
        name: 'Surprise',
        long: 3.0,
        at: (t) => {
          const jump = held(t, 0.05, 0.45, 0.05, 0.28),
            s = held(t, 0.05, 1.95, 0.06, 0.5),
            lean = held(t, 0.85, 2.45, 0.25, 0.5),
            k = blink(t, 1.75) + blink(t, 2.02) /* not while she stares */,
            wide = held(t, 0.05, 1.65, 0.06, 0.35);
          return {
            left: k > 0.02 ? k : -0.36 * wide,
            right: k > 0.02 ? k : -0.36 * wide,
            glad: 0.8,
            y: -0.04 * held(t, 0, 0.07, 0.02) + 0.13 * jump - 0.06 * lean,
            z: -0.05 * jump + 0.08 * lean,
            x: 0.04 * lean,
            pupil: 1 - 0.3 * wide + 0.12 * lean,
            bob: 3.2 * jump,
            bow: lerp(2.6, 0.4, s) + 2.6 * held(t, 1.8, 2.7, 0.3),
            tilt: 0.03 * (1 - s),
            half: 0.088 - lerp(0.03, 0.034, lean) * s,
            up: 0.046 * s * (1 - 0.35 * lean),
            down: 0.086 * s * (1 - 0.45 * lean),
            blush: 0.35 * lean,
          };
        },
        fx: [
          [0.08, 'bang', 1.45, 0.7, 0.34],
          [0.12, 'burst', -1.5, 0.55, 0.3],
          [0.5, 'spark', 1.6, 0.05, 0.22],
        ],
      },
      {
        id: 'squint',
        name: 'Squint',
        long: 3.6,
        at: (t) => {
          // her eyes shut to two happy bows, she rocks from side to side, peeps with one, and shuts it again
          const s = held(t, 0.12, 3.0, 0.18, 0.5),
            peep = held(t, 1.75, 2.15, 0.1, 0.14),
            shut = held(t, 0.16, 2.85, 0.13, 0.3),
            rock = sin((t - 0.2) * 4.6) * s;
          return {
            left: Math.max(1.04 * shut, blink(t, 3.1)),
            right: Math.max(1.04 * shut * (1 - 0.55 * peep), blink(t, 3.1)),
            glad: smooth(0.05, 0.2, t) * smooth(3.1, 2.9, t),
            y: -0.05 * held(t, 0, 0.2, 0.08) + 0.035 * s,
            z: 0.1 * rock + 0.02 * s,
            x: 0.03 * rock,
            bob: 1.6 * held(t, 0.16, 0.5, 0.07) + 0.5 * Math.abs(rock),
            bow: lerp(2.6, 3.6, s),
            half: 0.088 + 0.012 * s,
            tilt: 0.02,
            up: 0.006 * s,
            down: (0.036 + 0.008 * sin(t * 9)) * s,
            blush: 0.9 * s,
          };
        },
        fx: [
          [0.34, 'note', 1.45, 0.55, 0.28],
          [0.9, 'clover', -1.5, 0.35, 0.24],
          [1.5, 'note', -1.4, 0.75, 0.22],
        ],
      },
      {
        id: 'sweet',
        name: 'Sweet',
        long: 4.2,
        at: (t) => {
          // she lays her head to one side and looks up at one with large eyes; two soft blinks, and a smile that grows
          const s = held(t, 0.1, 3.5, 0.4, 0.7),
            soft = Math.max(blink(t, 0.7, 0.24), blink(t, 1.9, 0.24), blink(t, 2.2, 0.2)),
            smile = held(t, 1.1, 3.7, 0.5, 0.5);
          return {
            left: soft > 0.03 ? soft : -0.2 * s,
            right: soft > 0.03 ? soft : -0.2 * s,
            glad: 0.9,
            pupil: 1 + 0.22 * s,
            z: 0.17 * s + 0.012 * sin(t * 2.1) * s,
            y: -0.09 * s + 0.03 * smile,
            x: 0.06 * s,
            gy: 0.02 * s,
            bob: 0.8 * held(t, 0.15, 0.6, 0.14),
            bow: lerp(2.6, 4.6, s),
            half: lerp(0.088, 0.06, s) + 0.026 * smile,
            tilt: 0.03 * (1 - s),
            down: 0.018 * smile,
            blush: 1 * s,
          };
        },
        fx: [
          [1.2, 'heart', 1.45, 0.5, 0.3],
          [1.75, 'heart', 1.65, 0.05, 0.2],
          [2.3, 'spark', -1.5, 0.55, 0.26],
        ],
      },
      {
        id: 'sly',
        name: 'Sly',
        long: 3.7,
        at: (t) => {
          // half shut lids, one corner of her mouth up, a slow look from the side, and a brow that gives it away
          const s = held(t, 0.08, 3.0, 0.3, 0.5),
            look = held(t, 0.9, 1.9, 0.3, 0.3),
            k = blink(t, 2.35, 0.3);
          return {
            left: Math.max(0.42 * s, k),
            right: Math.max(0.3 * s, k),
            glad: 0.8,
            x: (0.13 - 0.05 * look) * s,
            z: (-0.09 + 0.02 * sin(t * 1.8)) * s,
            y: -0.035 * s,
            gx: lerp(-0.03, 0.012, look) * s,
            bow: lerp(2.6, 2.9, s),
            half: 0.088 - 0.006 * s,
            tilt: 0.03 + 0.075 * s,
            down: 0.012 * s * look,
            side: 0.006 * s,
            pupil: 1 - 0.14 * s,
            blush: 0.55 * s,
          };
        },
        fx: [
          [0.95, 'spark', -1.35, 0.55, 0.34],
          [2.4, 'heart', 1.45, 0.3, 0.24],
        ],
      },
    ];

const ACTS = MOODS;
export const FACES = VESPER ? OFTEN : ['wink', 'squint', 'sweet', 'sly', 'squint', 'sweet', 'shy', 'laugh', 'tongue', 'surprise']; // what they do by themselves (alive.js): mostly the soft ones

// a weight on a spring, in steps small enough for any picture rate
const swing = (o, to, [w, z], dt) => {
  const n = Math.max(1, Math.ceil(dt / 0.008)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    o.v += ((to - o.p) * w * w - 2 * z * w * o.v) * h;
    o.p += o.v * h;
  }
  return o.p;
};

export function createMood(mouth, U, fx, arms, cloth) {
  const now = { ...CALM },
    speed = Object.fromEntries(Object.keys(SPRING).map((k) => [k, 0]));
  let act = null,
    t = 0,
    sent = 0;
  const home = arms.home,
    run = { pole: V(), D: home.D.clone(), IN: home.IN.clone() },
    goal = V(),
    O = V();
  const idle = (s, clock) => SHAPES.rest.map((_, i) => [0.05 * sin(clock * 0.9 + i * 0.7 + s), 0.045 * sin(clock * 0.7 + i * 0.5 + 1 + s), 0, 0]); // her fingers are never quite still
  // her arms hang and go a little with her
  function hands(dt, head, clock, sharp = false) {
    goal.copy(home.W).add(O.set(0.02 * sin(clock * 0.62), 0.012 * now.bob + 0.014 * sin(clock * 1.5), 0.035 * sin(clock * 0.62 - 0.6)));
    if (VESPER) arms.reach(O.copy(HIP.at).add(goal.sub(home.W).multiplyScalar(0.35)), HIP.pole, HIP.D, HIP.IN, 1, HIP.turn);
    else arms.reach(goal, run.pole, run.D, run.IN, 0, 0);
    U.raised.value = 0;
    cloth.solid([]);
    for (const s of [-1, 1]) {
      const rest = idle(s, clock);
      arms.fingers(
        s,
        (VESPER && s < 0 ? HIP.fingers : SHAPES.rest).map((r, i) => r.map((v, j) => v + rest[i][j])),
        sharp ? 0 : dt,
        6,
      );
    }
  }
  const api = {
    FEELINGS,
    now,
    sign: { p: 0, t: 0, k: 0 } /* the clover in her eyes: how far open, since when, which feeling (main.js) */,
    get lids() {
      return [Math.min(1, now.left), Math.min(1, now.right)];
    } /* shut is shut: the swing must not press them further */,
    get busy() {
      return !!act;
    },
    get id() {
      return act?.id;
    },
    get t() {
      return t;
    },
    play(id, from = 0) {
      fx?.hush();
      act = ACTS.find((m) => m.id === id) ?? null;
      t = from;
      sent = from ? 99 : 0;
    },
    stop() {
      act = null;
    },
    // exactly where the act is, without any way there (for a tool that wants one moment: mood.show('tongue', 1.2))
    show(id, at) {
      act = ACTS.find((m) => m.id === id) ?? null;
      t = at;
      sent = 99;
      Object.assign(now, CALM, act?.at(at));
      hands(0, { x: now.x + REST[0], y: now.y + REST[1], z: now.z + REST[2] }, 0, true);
      api.send();
    },
    send() {
      U.glad.value = now.glad;
      U.blush.value = now.blush;
      U.puff.value = Math.max(-0.12, now.puff);
      const m = {
          bow: VESPER ? Math.min(-0.25, now.bow) /* she does not smile */ : now.bow,
          tilt: now.tilt,
          half: Math.max(0.02, now.half),
          up: Math.max(0, now.up),
          down: Math.max(0, now.down),
          tongue: Math.max(0, now.tongue),
          side: now.side,
        },
        flat = 60 * clamp(m.bow / 2.6);
      U.lipA.value.set(SHAPE.y, m.bow, flat, m.tilt);
      U.lipB.value.set(m.half, m.up, m.down, m.side);
      mouth.move(m);
    },
    // face: her eyes, mouth and what the head adds; then main.js turns the head, and hands() follows
    update(dt) {
      if (act) {
        t += dt;
        while (sent < act.fx.length && t >= act.fx[sent][0]) {
          const [, kind, x, y, size, more] = act.fx[sent++];
          fx?.pop(kind, { x, y, size, face: true, ...more });
        }
        if (t > act.long) act = null;
      }
      const g = api.sign,
        feel = !act && g.p > 0.01 ? FEELINGS[g.k % FEELINGS.length](g.p, g.t) : null,
        much = smooth(0.1, 0.7, g.p),
        aim = act ? act.at(t) : CALM;
      for (const n in CALM) {
        const to = feel && n in feel ? lerp(CALM[n], feel[n], much) : (aim[n] ?? CALM[n]);
        if (SPRING[n]) {
          const o = { p: now[n], v: speed[n] };
          swing(o, to, SPRING[n], dt);
          now[n] = o.p;
          speed[n] = o.v;
        } else now[n] = Math.abs(to - now[n]) < 1e-5 ? to : lerp(now[n], to, 1 - Math.exp(-(PACE[n] ?? 17) * dt));
      }
      api.send();
    },
    hands,
  };
  return api;
}
