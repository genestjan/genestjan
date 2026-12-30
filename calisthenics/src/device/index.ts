/** Sound, vibration and screen lock. Every call is safe on a phone that lacks the feature. */
import type { Cue } from '../contract.ts'

let audio: AudioContext | null = null
/** Browsers only allow sound after a tap, so call this from one. */
export function unlockSound() { try { audio ??= new AudioContext(); void audio.resume() } catch { audio = null } }
export function beep(hz = 880, ms = 120, level = .25) {
  if (!audio || audio.state !== 'running') return
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime
  o.frequency.value = hz; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + ms / 1000); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + ms / 1000)
}
const TONES: Record<Cue['sound'] | 'Go', [number, number]> = { Tick: [660, 110], Half: [520, 180], Down: [330, 140], Pause: [440, 90], Up: [660, 140], Top: [550, 90], Go: [990, 380] }
export const cue = (s: Cue['sound'] | 'Go') => beep(...TONES[s])
export const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* not allowed here */ } }

let lock: WakeLockSentinel | null = null, wanted = false
const take = async () => { if (!wanted || lock || document.visibilityState !== 'visible') return !!lock; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null }); return true } catch { return false } }
document.addEventListener('visibilitychange', () => void take())
/** Resolves to false when the phone will not keep its screen on. */
export const keepAwake = async (on: boolean): Promise<boolean> => { wanted = on; if (on) return take(); await lock?.release().catch(() => {}); lock = null; return false }
