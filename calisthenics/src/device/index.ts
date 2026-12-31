/** Sound, vibration and screen lock. Every call is safe on a phone that lacks the feature. */
import type { Cue } from '../contract.ts'

let audio: AudioContext | null = null
const listeners = new Set<(what: 'unlock' | 'cue') => void>()
const tell = (what: 'unlock' | 'cue') => listeners.forEach(f => f(what))
/** For sound.ts: hears when sound becomes possible and when a workout cue plays. */
export const onSound = (f: (what: 'unlock' | 'cue') => void) => { listeners.add(f) }
/** The one audio context of the app. Null until the first tap. */
export const audioContext = () => audio
/** Browsers only allow sound after a tap, so call this from one. */
export function unlockSound() { try { audio ??= new AudioContext(); audio.resume().then(() => tell('unlock')).catch(() => {}) } catch { audio = null } }
export function beep(hz = 880, ms = 120, level = .25) {
  if (!audio || audio.state !== 'running') return
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime
  o.frequency.value = hz; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + ms / 1000); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + ms / 1000)
}
const TONES: Record<Cue['sound'] | 'Go', [number, number]> = { Tick: [660, 110], Half: [520, 180], Down: [330, 140], Pause: [440, 90], Up: [660, 140], Top: [550, 90], Go: [990, 380] }
export const cue = (s: Cue['sound'] | 'Go') => { beep(...TONES[s]); tell('cue') }
export const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* not allowed here */ } }

let lock: WakeLockSentinel | null = null, wanted = false, told: ((held: boolean) => void) | undefined
const take = async () => {
  if (!wanted || lock || document.visibilityState !== 'visible') return !!lock
  try {
    const got = await navigator.wakeLock.request('screen')
    // the screen may have been closed, or another request answered, while we waited
    if (!wanted || lock) { await got.release().catch(() => {}); return !!lock }
    lock = got; got.addEventListener('release', () => { if (lock === got) lock = null }); told?.(true); return true
  } catch { return false }
}
document.addEventListener('visibilitychange', () => void take())
/** Resolves to false when the phone will not keep its screen on. `later` hears if a lock is obtained afterwards. */
export const keepAwake = async (on: boolean, later?: (held: boolean) => void): Promise<boolean> => { wanted = on; told = later; if (on) return take(); const held = lock; lock = null; await held?.release().catch(() => {}); return false }
