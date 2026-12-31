/** Poses that are not exercises: how fighters stand, wait, hit and fall. */
import { type Limb, type Pose } from './pose.ts'

const LEAD: Limb = { to: [.09, -.07, .36], byHead: 1, pole: [.45, -1, -.1], fingers: [-.3, .7, .65], palm: [-.85, .1, -.5], grip: 1 }, REAR: Limb = { to: [-.125, -.19, .15], byHead: 1, pole: [-.55, -1, .15], fingers: [.25, .9, .4], palm: [.9, 0, -.45], grip: 1 }
/** On guard: left foot in front, fists under the eyes, chin down behind the front shoulder. Hands are counted from the head, so it fits any body. */
export const GUARD: Pose = { hips: [6, -42, 0], back: [12, 0, 10], neck: [-10, 8, 32], at: [0, .95, -.03], knee: 24, legs: [{ to: [.13, .085, .28], pole: [.15, 0, 1], flat: 0, turn: -12 }, { to: [-.18, .12, -.28], pole: [-.6, 0, 1], flat: 24, turn: 42, toes: 24 }], arms: [LEAD, REAR] }
/** Between rounds: the same feet, the hands dropped off the face so that you can see who it is. */
export const READY: Pose = { ...GUARD, neck: [-6, 8, 26], arms: [{ ...LEAD, to: [.17, -.29, .30] }, { ...REAR, to: [-.15, -.30, .15] }] }
/** Under a swing: knees and hips do the work, eyes stay up, hands never leave home. */
export const DUCK: Pose = { hips: [30, -34, 0], back: [24, 0, 10], neck: [-34, 19, 24], at: [.04, .62, -.16], legs: [{ to: [.2, .085, .28], pole: [.35, 0, 1], flat: 0, turn: 0 }, { to: [-.2, .13, -.3], pole: [-.6, 0, 1], flat: 28, turn: 36, toes: 28 }], arms: [LEAD, REAR] }
/** The back hand, loaded: hips and shoulders wound away from the blow. */
export const LOAD: Pose = { hips: [10, -56, -3], back: [12, 0, -8], neck: [-10, 15, 60], at: [0, .92, -.06], knee: 36, legs: [{ to: [.13, .085, .3], pole: [.15, 0, 1], flat: 0, turn: -10 }, { to: [-.17, .1, -.28], pole: [-.7, 0, 1], flat: 10, turn: 54, toes: 10 }], arms: [LEAD, { to: [-.2, -.2, .06], byHead: 1, pole: [-.7, -.8, -.6], fingers: [.2, .4, .9], palm: [.6, -.7, -.2], grip: 1 }] }
/** The cross: the back heel turns out, then the hip, the shoulder, the fist. */
export const CROSS: Pose = { hips: [12, 30, 3], back: [8, 0, 26], neck: [-12, -10, -54], at: [.02, .92, .1], knee: 22, legs: [{ to: [.13, .085, .32], pole: [.2, 0, 1], flat: 0, turn: -6 }, { to: [-.15, .17, -.28], pole: [.1, 0, 1], flat: 46, turn: 2, toes: 46 }], arms: [{ to: [.13, -.12, .19], byHead: 1, pole: [.6, -1, .1], fingers: [-.25, .9, .35], palm: [-.85, .1, -.45], grip: 1 }, { to: [.02, -.1, .9], byHead: 1, pole: [-.9, -.6, 0], fingers: [0, 0, 1], palm: [0, -1, 0], grip: 1, blade: [.03, .03] }] }

/** The jab: the front hand goes out and the shoulder follows to the chin. */
export const JAB: Pose = { hips: [8, -54, 0], back: [10, 0, -6], neck: [-10, 11, 60], at: [.03, .93, .06], knee: 22, legs: [{ to: [.12, .085, .4], pole: [.15, 0, 1], flat: 0, turn: -12 }, { to: [-.17, .14, -.28], pole: [-.5, 0, 1], flat: 32, turn: 40, toes: 32 }], arms: [{ to: [-.02, -.1, .86], byHead: 1, pole: [.9, -.6, 0], fingers: [0, 0, 1], palm: [0, -1, 0], grip: 1, blade: [.03, .03] }, REAR] }

/** Everything behind one punch: long back leg, head past the front knee, the other arm thrown up and back. For the finishing blow only. */
export const COIL: Pose = { hips: [16, -66, 8], back: [12, 4, -22], neck: [-14, 9, 78], at: [0, .84, -.16], knee: 50, legs: [{ to: [.15, .085, .34], pole: [.2, 0, 1], flat: 0, turn: -8 }, { to: [-.2, .1, -.40], pole: [-.8, 0, .8], flat: 12, turn: 62, toes: 12 }], arms: [{ to: [.10, -.16, .50], byHead: 1, pole: [.7, -.8, 0], fingers: [-.2, .4, 1], palm: [-.5, -.8, 0], grip: .5 }, { to: [-.26, -.20, -.20], byHead: 1, pole: [-.6, .2, -1], fingers: [.3, .1, 1], palm: [.5, -.8, 0], grip: 1 }] }
export const LUNGE: Pose = { hips: [22, 34, -4], back: [6, -2, 20], neck: [-20, -10, -52], at: [0, .80, .16], knee: 14, legs: [{ to: [.14, .085, .50], pole: [.25, 0, 1], flat: 0, turn: -4 }, { to: [-.15, .19, -.50], pole: [.1, -.2, 1], flat: 56, turn: 0, toes: 52 }], arms: [{ to: [.40, .02, -.42], byHead: 1, pole: [.6, .8, -.6], fingers: [.4, .8, -.5], palm: [-.7, .2, -.6], grip: .8 }, { to: [.03, -.04, .92], byHead: 1, pole: [-.9, -.3, 0], fingers: [0, 0, 1], palm: [0, -1, 0], grip: 1, blade: [.03, .05] }] }

const STAND: Pose['legs'] = [{ to: [.34, .09, .14], pole: [.7, 0, 1], flat: 0, turn: 26 }, { to: [-.36, .09, -.12], pole: [-.7, 0, 1], flat: 0, turn: 30 }]
/** A giant leaning over you. */
export const LOOM: Pose = { hips: [20, 8, 0], back: [24, 0, 4], neck: [-20, 0, -4], at: [0, .82, 0], legs: STAND,
  arms: [{ to: [.86, .62, .52], pole: [1, .5, -.6], fingers: [-.1, -1, .4], palm: [-.6, -.2, -.6], grip: .35 }, { to: [-.80, 1.12, .62], pole: [-1, .1, -.7], fingers: [.2, -.2, 1], palm: [.2, -1, .1], grip: .3 }] }
/** Its arm goes back, sweeps level, and carries it round. */
export const WIND: Pose = { hips: [10, 34, 0], back: [6, -6, 22], neck: [-6, 0, -40], at: [.05, .86, -.05], legs: STAND, arms: [{ to: [1.06, 1.38, -.28], pole: [.4, .4, -1], fingers: [.4, .3, -.6], palm: [-.4, -.2, .8], grip: .9 }, { to: [-.62, .92, .62], pole: [-1, 0, -.5], fingers: [.2, 0, 1], palm: [.6, -.8, 0], grip: .5 }] }
export const SWEEP: Pose = { hips: [30, -6, 0], back: [34, 6, -10], neck: [-34, 0, 12], at: [0, .78, .10], legs: STAND, arms: [{ to: [.10, .74, 1.12], pole: [1, .3, .1], fingers: [-1, 0, .4], palm: [0, 0, -1], grip: .95 }, { to: [-.70, .80, .10], pole: [-1, .3, -.6], fingers: [-.2, -.6, .4], palm: [.6, 0, -.8], grip: .5 }] }
export const PAST: Pose = { hips: [28, -36, 0], back: [28, 10, -26], neck: [-26, 0, 40], at: [-.05, .80, .06], legs: STAND, arms: [{ to: [-.72, .66, .66], pole: [.6, .4, .8], fingers: [-1, -.1, -.2], palm: [.2, 0, -1], grip: .9 }, { to: [-.76, .92, -.20], pole: [-1, .2, -.6], fingers: [-.2, -.6, -.3], palm: [.6, 0, -.8], grip: .4 }] }
/** Hit in the chest: it folds back and the arms fly. */
export const REEL: Pose = { hips: [-16, 10, 4], back: [-22, 6, 8], neck: [-24, 0, 6], at: [0, .84, -.22], legs: [{ to: [.32, .09, .18], pole: [.6, 0, 1], flat: 0, turn: 24 }, { to: [-.34, .09, -.34], pole: [-.6, 0, 1], flat: 0, turn: 30 }],
  arms: [{ to: [1.02, 1.52, .16], pole: [.5, -.6, -1], fingers: [.5, .7, .4], palm: [-.3, .2, 1], grip: .1 }, { to: [-.96, 1.30, .30], pole: [-.5, -.8, -1], fingers: [-.5, .5, .6], palm: [.3, .2, 1], grip: .1 }] }

/** One hand held out flat over the player: this is what heavy looks like. */
export const PRESS: Pose = { hips: [30, 4, 0], back: [26, 0, 0], neck: [-6, 0, 0], at: [0, .80, .04], legs: STAND, arms: [{ to: [.42, 1.02, 1.05], pole: [1, .5, -.2], fingers: [-.2, -.25, 1], palm: [0, -1, -.1], grip: .12 }, { to: [-.44, 1.02, 1.02], pole: [-1, .5, -.2], fingers: [.2, -.25, 1], palm: [0, -1, -.1], grip: .12 }] }
/** On its knees, hands on the ground, head down: not beaten, only allowed to stop. */
export const KNEEL: Pose = { hips: [34, 0, 0], back: [34, 0, 0], neck: [26, 0, 0], at: [0, .47, -.10], legs: [{ to: [.24, .09, -.46], pole: [.3, -.4, 1], flat: 62, turn: 6, toes: 40 }, { to: [-.24, .09, -.46], pole: [-.3, -.4, 1], flat: 62, turn: 6, toes: 40 }],
  arms: [{ to: [.46, .14, .52], pole: [1, .4, -.4], fingers: [-.3, -.2, 1], palm: [0, -1, 0], grip: .3 }, { to: [-.46, .14, .52], pole: [-1, .4, -.4], fingers: [.3, -.2, 1], palm: [0, -1, 0], grip: .3 }] }
/** Standing easy: weight on one leg, hips and shoulders tipped against each other. The fight is over. */
export const EASE: Pose = { hips: [-3, -14, 5], back: [-2, -9, 6], neck: [5, 3, 10], at: [-.03, 1, 0], knee: 3, legs: [{ to: [.17, .085, .13], pole: [.45, 0, 1], flat: 0, turn: 24 }, { to: [-.1, .085, -.05], pole: [-.2, 0, 1], flat: 0, turn: 14 }], arms: [{ to: [.33, .93, .1], pole: [.8, 0, -1], fingers: [-.02, -1, .25], palm: [-.9, 0, -.4], grip: .55 }, { to: [-.31, .92, .02], pole: [-.7, 0, -1], fingers: [.05, -1, .2], palm: [.9, 0, -.4], grip: .7 }] }

/** snap: at once, then settling. soft: both ends. in: slow, then fast. out: fast, then slower and slower, the way a wind-up fills. */
export type Ease = 'snap' | 'soft' | 'in' | 'out' | 'hold'
const E: Record<Ease, (k: number) => number> = { snap: k => 1 - (1 - k) ** 4, soft: k => k * k * (3 - 2 * k), in: k => k * k * k, out: k => 1 - (1 - k) ** 2.6, hold: () => 0 }
/** A run of poses: [second, pose, how it leaves that pose]. Drawn on twos (12 a second) unless told otherwise, as hand-drawn action is. */
export function act(keys: [number, Pose, Ease?][], t: number, rate = 12): Pose {
  if (rate) t = Math.floor(t * rate + 1e-4) / rate; let i = 0; while (i < keys.length - 1 && keys[i + 1]![0] <= t) i++
  const a = keys[i]!, b = keys[i + 1]; if (!b) return a[1]; const k = E[a[2] ?? 'soft']((t - a[0]) / (b[0] - a[0])); return k <= 0 ? a[1] : { blend: [a[1], b[1], k] }
}
/** Breath and weight: nobody ever stands quite still. */
export const alive = (p: Pose, t: number, much = 1): Pose => ({ ...p, breath: Math.sin(t * 2.6) * much })
