// A rhythm, as values every shader may use: many small things are ready to move with music. Nothing here drives them, so all of it stays 0 and everything rests. To let her hear something, set these values in every picture (main.js, frame) from whatever you play.
// thump: the great beat, up at once and softly down; since: seconds since the last one that begins a half bar, for waves that run outward; dance: how far she has got into the song; notes: four lights, from low to high; every note of the melody strikes the one of its pitch; hats: two lights in turn for what only ticks
// cone: the membrane of a loudspeaker, pushed out by the bass and swinging back a little behind its rest (-0.3 to 1.1); swell: the great beat once more, but soft, for light that breathes; burst: up while a fast roll goes, with a stroke on each of its notes; crowd: how much sounds just now, for how many specks there are
// roll: how far a fast roll has got (0 to 1, one step on every stroke) and how much it is seen
import * as THREE from 'three/webgpu';
import { abs, dot, exp, floor, max, mix, smoothstep, step, vec4 } from 'three/tsl';
import { uniform } from './values.js';
export const PULSE = {
  thump: uniform(0),
  since: uniform(9),
  dance: uniform(0),
  notes: uniform(new THREE.Vector4()),
  hats: uniform(new THREE.Vector2()),
  cone: uniform(0),
  swell: uniform(0),
  burst: uniform(0),
  crowd: uniform(0),
  roll: uniform(new THREE.Vector2()),
};
// which of the four lights something with the chance r (0 to 1) listens to
export const noteOf = (r) =>
  typeof r === 'number'
    ? PULSE.notes['xyzw'[Math.floor(r * 3.999)]]
    : dot(PULSE.notes, max(abs(vec4(0, 1, 2, 3).sub(floor(r.mul(3.999)))).oneMinus(), 0));
export const hatOf = (r) => mix(PULSE.hats.x, PULSE.hats.y, step(0.5, r));
// the great beat as it arrives a while later, for things that stand one behind the other: so it runs through them
export const ripple = (late) => {
  const s = PULSE.since.sub(late);
  return smoothstep(-0.03, 0.04, s)
    .mul(exp(s.max(0).div(-0.2)))
    .mul(PULSE.dance);
};
// how large a clover in the iris is beside its own size: it lies a little smaller while there is music, and jumps up to it. Never above 1, there its cell ends
export const leap = () => PULSE.thump.mul(0.19).sub(PULSE.dance.mul(0.22)).add(1);
