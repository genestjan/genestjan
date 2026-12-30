/** Reward effects: sparks, sound and vibration. All of them respect the settings and the phone's reduced-motion wish. */
import { beep, buzz } from '../device/index.ts'
import { state } from '../state.ts'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Notes in Hz, each 90 ms after the last. */
const TUNES = { set: [660, 880], done: [523, 659, 784, 1047], record: [784, 988, 1319], unlock: [392, 523, 659, 1047], level: [523, 784, 1047, 1319, 1568], chest: [330, 392, 494, 659, 988] }
const BUZZ = { set: [30], done: [40, 60, 40, 60, 120], record: [30, 40, 80], unlock: [60, 50, 60, 50, 160], level: [40, 40, 40, 40, 200], chest: [20, 30, 20, 30, 20, 30, 180] }
export type Moment = keyof typeof TUNES
/** Plays the sound and the vibration of one good moment. */
export function cheer(what: Moment) {
  if (state.settings.haptics) buzz(BUZZ[what])
  if (state.settings.sound) TUNES[what].forEach((hz, i) => setTimeout(() => beep(hz, 240, .16), i * 90))
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; size: number; hue: number }
let canvas: HTMLCanvasElement | null = null, sparks: Spark[] = [], frame = 0, last = 0
function draw(now: number) {
  const c = canvas!, g = c.getContext('2d')!, dt = Math.min(.04, (now - last) / 1000); last = now
  g.clearRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'
  sparks = sparks.filter(s => (s.life -= dt) > 0)
  for (const s of sparks) {
    s.vy += 900 * dt; s.vx *= 1 - 1.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt
    g.strokeStyle = `hsl(${s.hue} 100% ${48 + 25 * Math.min(1, s.life)}% / ${Math.min(1, s.life * 1.6)})`; g.lineWidth = s.size
    g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * .03, s.y - s.vy * .03); g.stroke()
  }
  if (sparks.length) frame = requestAnimationFrame(draw)
  else { frame = 0; canvas?.remove(); canvas = null }
}
/** Hot sparks from the middle of an element, or of the screen. `power` 1 is a set, 3 is a level. */
export function burst(from?: Element | null, power = 1) {
  if (calm()) return
  const box = from?.getBoundingClientRect(), x = box ? box.left + box.width / 2 : innerWidth / 2, y = box ? box.top + box.height / 2 : innerHeight * .4
  if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'fx'; canvas.setAttribute('aria-hidden', 'true'); canvas.width = innerWidth; canvas.height = innerHeight; document.body.append(canvas) }
  for (let i = 0; i < Math.min(160, 45 * power); i++) {
    const a = Math.random() * 2 * Math.PI, v = (180 + Math.random() * 520) * (.8 + power * .15)
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, life: .5 + Math.random() * .8, size: 1.5 + Math.random() * 2.5, hue: Math.random() < .3 ? 42 : 4 + Math.random() * 22 })
  }
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw) }
}
