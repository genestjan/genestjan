// She moves her ears. Now and then both flick, two or three quick beats one after the other, each weaker; they rise when she is startled or delighted and sink when she is shy or sulks.
// The root is a quick muscle, the point a light leaf behind it: it comes later, goes too far and trembles out. So nothing here is a curve that was drawn: only where the muscle wants to be, and two springs.
import { clamp, smooth } from './build.js';

const FEEL = { surprise: 0.17, laugh: 0.06, wink: 0.07, tongue: 0.05, shy: -0.15 },
  H = 1 / 240;
export function createEars() {
  const o = { up: 0, v: 0, tip: 0, w: 0 };
  let from = -9,
    due = 5,
    beats = [],
    left = 0;
  // a flick: first a little down, then up at once and back; big, small, smaller
  let asked = false;
  const flick = (now, ask = false) => {
    if (ask) {
      asked = true;
      return;
    }
    from = now;
    const n = Math.random() < 0.35 ? 3 : 2;
    let t = 0.1;
    beats = [];
    for (let i = 0; i < n; i++) {
      beats.push([t, 0.2 * 0.72 ** i]);
      t += 0.19 + 0.05 * Math.random() + (Math.random() < 0.25 ? 0.16 : 0);
    }
  };
  return {
    o,
    flick,
    update(dt, now, { mood, lit, quiet, speed }) {
      if (quiet) {
        o.up = o.v = o.tip = o.w = 0;
        due = now + 4;
        return o;
      }
      if (asked) {
        asked = false;
        flick(now);
      }
      if (now > due) {
        if (!mood && speed < 0.6) flick(now);
        due = now + 7 + Math.random() * 11;
      }
      left = Math.min(left + dt, 0.05);
      let goal = (FEEL[mood] ?? 0) + 0.06 * lit;
      const t = now - from;
      if (t < 1.6) {
        goal -= 0.05 * smooth(0, 0.05, t) * smooth(0.12, 0.08, t);
        for (const [a, k] of beats) goal += k * smooth(a, a + 0.05, t) * smooth(a + 0.13, a + 0.07, t);
      }
      goal += clamp(-speed * 0.012, -0.05, 0); // turned fast they lie back a little
      for (; left >= H; left -= H) {
        o.v += ((goal - o.up) * 1500 - o.v * 46) * H;
        o.up += o.v * H;
        const a = (goal - o.up) * 1500 - o.v * 46;
        o.w += (-o.tip * 620 - o.w * 15 - clamp(a, -90, 90) * 0.55) * H;
        o.tip = clamp(o.tip + o.w * H, -0.3, 0.3);
      }
      return o;
    },
  };
}
