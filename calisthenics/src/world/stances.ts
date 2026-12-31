/** Poses that are not exercises: how fighters stand, wait, hit and fall. */
import { mix, type Pose } from './pose.ts'

const FEET: Pose['legs'] = [{ to: [.15, .085, .30], pole: [.35, 0, 1], flat: 0, turn: -6 }, { to: [-.20, .125, -.32], pole: [-.6, 0, .9], flat: 26, turn: 44, toes: 26 }]
/** On guard: left foot in front, hands by the chin. */
export const GUARD: Pose = { hips: [4, -34, 0], back: [8, 0, 12], neck: [-6, 0, 24], at: [0, .93, 0], legs: FEET,
  arms: [{ to: [.19, 1.40, .45], pole: [.75, -1, -.1], fingers: [-.35, .55, .8], palm: [-.8, .1, -.5], grip: 1 }, { to: [-.13, 1.36, .24], pole: [-.9, -1, -.2], fingers: [.30, .85, .5], palm: [.8, 0, -.5], grip: 1 }] }
/** Under a swing: knees do the work, eyes stay up. */
export const DUCK: Pose = { hips: [20, -26, 5], back: [20, 4, 14], neck: [-22, 0, 12], at: [.03, .56, -.14], legs: FEET,
  arms: [{ to: [.20, 1.06, .56], pole: [.7, -1, -.1], fingers: [-.3, .8, .4], palm: [-.8, .1, -.4], grip: 1 }, { to: [-.12, 1.0, .57], pole: [-.8, -1, -.2], fingers: [.25, .85, .4], palm: [.8, 0, -.4], grip: 1 }] }
/** The back hand, loaded. */
export const LOAD: Pose = { hips: [4, -50, -4], back: [6, 0, -12], neck: [-2, 0, 52], at: [.02, .84, -.06], legs: [{ to: [.15, .085, .30], pole: [.35, 0, 1], flat: 0, turn: -6 }, { to: [-.20, .10, -.32], pole: [-.6, 0, .9], flat: 8, turn: 60, toes: 8 }],
  arms: [{ to: [.16, 1.34, .42], pole: [.8, -1, 0], fingers: [-.4, .5, .8], palm: [-.8, .1, -.5], grip: 1 }, { to: [-.34, 1.24, -.10], pole: [-.8, -.2, -1], fingers: [.2, .1, 1], palm: [.2, -1, 0], grip: 1 }] }
/** The cross: hip and back foot turn, the other hand stays home. */
export const CROSS: Pose = { hips: [8, 30, 8], back: [6, 10, 24], neck: [-4, 0, 4], at: [-.05, .86, .08], legs: [{ to: [.15, .085, .32], pole: [.35, 0, 1], flat: 0, turn: -4 }, { to: [-.18, .155, -.30], pole: [-.2, 0, 1], flat: 44, turn: 6, toes: 44 }],
  arms: [{ to: [.27, 1.33, .22], pole: [.9, -1, -.2], fingers: [-.3, .8, .4], palm: [-.8, .1, -.5], grip: 1 }, { to: [-.03, 1.33, .88], pole: [-1, -.35, 0], fingers: [.02, 0, 1], palm: [0, -1, 0], grip: 1 }] }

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

export type Ease = 'snap' | 'soft' | 'in' | 'hold'
const E: Record<Ease, (k: number) => number> = { snap: k => 1 - (1 - k) ** 4, soft: k => k * k * (3 - 2 * k), in: k => k * k * k, hold: () => 0 }
/** A run of poses: [second, pose, how it leaves that pose]. Drawn on twos (12 a second) unless told otherwise, as hand-drawn action is. */
export function act(keys: [number, Pose, Ease?][], t: number, rate = 12): Pose {
  if (rate) t = Math.floor(t * rate + 1e-4) / rate; let i = 0; while (i < keys.length - 1 && keys[i + 1]![0] <= t) i++
  const a = keys[i]!, b = keys[i + 1]; if (!b) return a[1]; return mix(a[1], b[1], E[a[2] ?? 'soft']((t - a[0]) / (b[0] - a[0])))
}
/** Breath and weight: nobody ever stands quite still. */
export const alive = (p: Pose, t: number, much = 1): Pose => { const s = Math.sin(t * 2.6) * much, at = p.at ?? [0, .93, 0]; return { ...p, at: [at[0], at[1] + s * .008, at[2]], back: [(p.back?.[0] ?? 0) - s * 1.6, p.back?.[1] ?? 0, p.back?.[2] ?? 0] } }
