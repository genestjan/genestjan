// How Vesper behaves (mood.js): she moves little and slowly, never laughs out loud, and always from above. She never smiles (mood.js holds the corners of her mouth down for her whatever a feeling asks for): eyes, lids and head say it all.
import { V } from '../build.js';

// one hand at her waist: where the wrist is, which way the elbow points, where fingers and palm look
export const HIP = {
  at: V(-1.14, -4.42, -0.06),
  pole: V(-1, -0.35, -0.55),
  D: V(0.26, -0.42, 0.87).normalize(),
  IN: V(0.88, 0.06, -0.42).normalize(),
  turn: 0.85,
  fingers: [
    [0.1, 0.25, 0.12, 0.02],
    [0.14, 0.28, 0.14, 0],
    [0.18, 0.32, 0.16, 0],
    [0.24, 0.36, 0.18, -0.03],
    [-0.15, 0.05, 0.05, 0],
  ],
};

// while the star stands open in her eyes
export const FEELS = ({ held, sin }) => [
  (s, t) => ({ bow: -0.9, tilt: 0.02, half: 0.086, left: 0.2, right: 0.12, y: 0.05, z: -0.03, side: 0.003 * sin(t * 2) }),
  (s, t) => ({ bow: -0.5, tilt: 0.01, half: 0.075, left: -0.06, right: -0.06, y: 0.03, x: 0.03 * sin(t * 0.8) }),
  (s, t) => ({ bow: -0.8, tilt: 0.02, half: 0.084, left: 0.26, right: 0.3, y: 0.06, x: -0.05 }),
];

export const ACTS = ({ held, sin, blink, lerp, SHAPE }) => {
  const B = SHAPE.bow,
    H = SHAPE.half,
    T = SHAPE.tilt;
  return [
    {
      id: 'above',
      name: 'Look down',
      long: 4.2,
      at: (t) => {
        // the chin goes up, slowly, the lids sink: she measures one from head to foot
        const s = held(t, 0.1, 3.6, 0.55, 0.7),
          scan = held(t, 1.0, 2.7, 0.7, 0.5);
        return {
          y: 0.17 * s,
          z: -0.05 * s,
          left: 0.32 * s + 0.07,
          right: 0.32 * s + 0.07,
          gy: (-0.012 - 0.016 * scan) * s,
          bow: lerp(B, -1.1, s),
          tilt: lerp(T, 0.02, s),
          half: H - 0.008 * s,
        };
      },
      fx: [],
    },
    {
      id: 'doubt',
      name: 'Doubt',
      long: 3.8,
      at: (t) => {
        // a short look aside, then one lid sinks lower than the other: she does not believe a word
        const s = held(t, 0.35, 3.2, 0.3, 0.6),
          away = held(t, 0, 0.7, 0.16, 0.24);
        return {
          x: -0.06 * away + 0.05 * s,
          z: 0.05 * s,
          y: 0.035 * s,
          gx: -0.02 * away,
          left: 0.07 + 0.27 * s,
          right: 0.07 + 0.02 * s,
          bow: lerp(B, -1.3, s),
          tilt: lerp(T, -0.06, s),
          half: H - 0.01 * s,
          side: 0.008 * s,
        };
      },
      fx: [],
    },
    {
      id: 'glance',
      name: 'Look away',
      long: 3.9,
      at: (t) => {
        // "hmph": she turns her face away, eyes shut, and looks back out of the corner of one eye
        const s = held(t, 0.08, 3.1, 0.2, 0.6),
          shut = held(t, 0.12, 1.5, 0.12, 0.2),
          back = held(t, 1.6, 2.9, 0.2, 0.4);
        return {
          x: -0.34 * s + 0.07 * back,
          y: 0.09 * s,
          z: 0.03 * s,
          left: Math.max(shut, 0.07 + 0.16 * back),
          right: Math.max(shut, 0.07 + 0.16 * back),
          gx: 0.042 * back,
          bow: lerp(B, -0.6, s),
          tilt: lerp(T, 0.02, s),
          half: H - 0.02 * s,
          blush: 0,
          bob: 0.7 * held(t, 0.05, 0.4, 0.1),
        };
      },
      fx: [],
    },
    {
      id: 'sigh',
      name: 'Sigh',
      long: 3.9,
      at: (t) => {
        // she breathes in, shuts her eyes, lets it go, and is patient once more
        const air = held(t, 0.05, 0.95, 0.4, 0.4),
          s = held(t, 0.5, 2.6, 0.3, 0.5);
        return {
          y: 0.07 * air - 0.075 * s,
          z: 0.035 * s,
          left: Math.max(0.07, held(t, 0.45, 2.2, 0.2, 0.25)),
          right: Math.max(0.07, held(t, 0.45, 2.2, 0.2, 0.25)),
          bob: 1.9 * air,
          half: H - 0.022 * s,
          bow: lerp(B, -0.5, s),
          tilt: T * (1 - 0.7 * s),
          up: 0.007 * s,
          down: 0.026 * held(t, 0.95, 2.1, 0.12, 0.4),
        };
      },
      fx: [],
    },
    {
      id: 'glare',
      name: 'Glare',
      long: 3.4,
      at: (t) => {
        // quite still, the lids a little lower, straight at one
        const s = held(t, 0.05, 2.8, 0.16, 0.5);
        return {
          y: -0.075 * s,
          left: 0.07 + 0.17 * s,
          right: 0.07 + 0.17 * s,
          gy: 0.012 * s,
          bow: lerp(B, -0.5, s),
          tilt: T * (1 - s),
          half: H - 0.012 * s,
          pupil: 1 - 0.2 * s,
        };
      },
      fx: [[0.2, 'burst', 1.45, 0.6, 0.28]],
    },
    {
      id: 'caught',
      name: 'Caught',
      long: 4.0,
      at: (t) => {
        // for a moment her eyes open wide, she notices it, and looks away
        const s = held(t, 0.1, 1.7, 0.3, 0.2),
          off = held(t, 1.75, 3.4, 0.14, 0.6);
        return {
          left: Math.max(0.07 - 0.2 * s + 0.2 * off, blink(t, 1.72), blink(t, 1.98)),
          right: Math.max(0.07 - 0.2 * s + 0.2 * off, blink(t, 1.72), blink(t, 1.98)),
          bow: lerp(lerp(B, -0.3, s), -1.0, off),
          tilt: lerp(T, 0.02, s),
          half: H - 0.012 * off,
          x: -0.2 * off,
          y: -0.02 * s + 0.06 * off,
          gx: -0.02 * off,
          blush: 0.35 * off,
          pupil: 1 + 0.14 * s,
        };
      },
      fx: [[0.5, 'burst', 1.45, 0.5, 0.26]],
    },
  ];
};
export const FACES = ['doubt', 'above', 'glance', 'sigh', 'above', 'doubt', 'glare', 'caught'];
