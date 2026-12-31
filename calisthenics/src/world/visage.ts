/**
 * The face, drawn as line art on a small picture that lies on the front of the head: lids, lashes, iris, brows, nose, lips, teeth, tongue.
 * Lengths are centimetres on the head, from the middle of the eyes; x is the figure's left, y is up.
 * A feeling is a handful of numbers, so one face can move into another.
 */
import { CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { light } from './ink.ts'

export interface Feeling {
  /** height of the brows at the nose and at the temple, cm */ browIn: number; browOut: number; /** brows drawn together, 0 to 1 */ knit: number
  /** upper lid: 0 shut, 1 at ease, 2.2 as wide as it goes. Lower lid: 0 at ease, 1 pushed up, -1 pulled down */ lid: number; low: number
  /** size of the iris, 1 at ease. Fear makes it a dot in the white */ iris: number
  /** mouth: half its width, corners up or down (-1 to 1), how far it is open, teeth (0 none, 1 the upper row, 2 gritted on one side, 3 both rows bared to the gums), one side pulled up */ wide: number; corner: number; open: number; teeth: number; smirk: number
  /** jaw dropped, 0 to 1 */ jaw: number; /** lines of effort */ strain: number; /** shadows under the eyes */ tired: number; /** drops of sweat */ sweat: number
  /** the upper half of the face in shadow */ gloom: number; /** a hard shadow down one side of the face, for terror and rage */ split: number
}
const CALM: Feeling = { browIn: 0, browOut: 0, knit: .15, lid: .92, low: 0, iris: 1, wide: 1.5, corner: -.15, open: 0, teeth: 0, smirk: 0, jaw: 0, strain: 0, tired: 0, sweat: 0, gloom: 0, split: 0 }
const like = (p: Partial<Feeling>): Feeling => ({ ...CALM, ...p })
export const FEELINGS = {
  calm: CALM,
  focus: like({ browIn: -.42, browOut: .06, knit: .55, lid: .80, low: .22, corner: -.35, wide: 1.4 }),
  grit: like({ browIn: -.62, browOut: .22, knit: 1, lid: .86, low: .35, iris: .92, wide: 1.6, open: .34, teeth: 2, strain: .7 }),
  shout: like({ browIn: -.66, browOut: .34, knit: 1, lid: 1.25, low: .1, iris: .74, wide: 1.55, corner: -.1, open: 1, teeth: 1, jaw: 1, strain: 1, split: 1 }),
  shock: like({ browIn: .45, browOut: .35, knit: .1, lid: 1.95, low: -.8, iris: .50, wide: 1.0, corner: -.3, open: .42, jaw: .45 }),
  fear: like({ browIn: .15, browOut: -.05, knit: .9, lid: 1.9, low: -.7, iris: .42, wide: 1.75, corner: -.6, open: .62, teeth: 3, jaw: .4, strain: .8, sweat: 1, split: 1 }),
  pain: like({ browIn: -.45, browOut: -.05, knit: 1, lid: .20, low: .7, wide: 1.7, corner: -.5, open: .44, teeth: 3, jaw: .2, strain: 1, sweat: .6 }),
  tired: like({ browIn: .10, browOut: -.12, knit: .2, lid: .62, low: .05, wide: 1.1, corner: -.3, open: .24, jaw: .25, tired: 1, sweat: 1 }),
  smile: like({ browIn: .10, browOut: .14, knit: 0, lid: .78, low: .55, wide: 1.85, corner: .8 }),
  laugh: like({ browIn: .28, browOut: .25, knit: 0, lid: .04, low: .8, wide: 1.7, corner: .8, open: .62, teeth: 1, jaw: .6 }),
  smirk: like({ browIn: -.30, browOut: .12, knit: .3, lid: .78, low: .2, wide: 1.6, corner: .05, open: .12, teeth: 1, smirk: 1, gloom: .8 }),
  sad: like({ browIn: .40, browOut: -.25, knit: .4, lid: .72, low: .05, wide: 1.2, corner: -.8 }),
  doubt: like({ browIn: -.22, browOut: .18, knit: .4, lid: .80, low: .1, wide: 1.2, corner: -.5 }),
} satisfies Record<string, Feeling>
/** Talking is three drawings of the mouth and nothing else: shut, half open, open. */
export const TALK: Partial<Feeling>[] = [{ open: 0, teeth: 0, jaw: 0, smirk: 0 }, { open: .24, teeth: 1, jaw: .12, wide: 1.35, smirk: 0 }, { open: .52, teeth: 1, jaw: .45, wide: 1.25, smirk: 0 }]
export type Mood = keyof typeof FEELINGS
export const blend = (a: Feeling, b: Feeling, k: number): Feeling => { const o = {} as Feeling; for (const n in a) { const q = n as keyof Feeling; o[q] = q === 'teeth' || q === 'split' || q === 'gloom' ? (k < .5 ? a[q] : b[q]) : a[q] + (b[q] - a[q]) * k } return o }

/** What does not change with a feeling: whose face it is. */
export interface Traits { eyeX: number; nose: number; lip: number; chin: number; size: number; sharp: number; brow: number; iris: string; hair: string; skin: string; /** 0 a woman's face as drawings have it, 1 a man's */ frame: number; /** no fringe to throw a shadow on the brow */ shorn?: boolean }
type P = [number, number]
const INK = '#0c0910', mixHex = (a: string, b: string, k: number) => { const n = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), p = n(a), q = n(b); return `rgb(${p.map((x, i) => Math.round(x + (q[i]! - x) * k)).join(',')})` }

/** The part of the head the picture covers, cm. */
export const PLATE = { w: 18, top: 6.5, h: 18 }
export class Visage {
  texture: CanvasTexture; private g: CanvasRenderingContext2D; private k: number; private last = ''
  constructor(size = 1024) {
    const c = document.createElement('canvas'); c.width = c.height = size; this.k = size / PLATE.w; this.g = c.getContext('2d')!
    this.texture = new CanvasTexture(c); this.texture.colorSpace = SRGBColorSpace; this.texture.anisotropy = 4; this.texture.minFilter = LinearMipmapLinearFilter; this.texture.magFilter = LinearFilter
  }
  dispose() { this.texture.dispose() }

  /** A line of ink that swells and thins: `w` gives its width, cm, from 0 to 1 along it. */
  private line(pts: P[], w: (t: number) => number, colour = INK) {
    const g = this.g, n = 26, a: P[] = [], b: P[] = []
    for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = at(pts, t), [x2, y2] = at(pts, Math.min(1, t + .01)), [x1, y1] = at(pts, Math.max(0, t - .01)), l = Math.hypot(x2 - x1, y2 - y1) || 1, h = Math.max(0, w(t)) * this.bold / 2, nx = -(y2 - y1) / l * h, ny = (x2 - x1) / l * h; a.push([x + nx, y + ny]); b.unshift([x - nx, y - ny]) }
    g.fillStyle = colour; g.beginPath(); [...a, ...b].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill()
  }
  private bold = 1; private small = false; private dusk = '#000'
  private shape(d: (string | number)[], fill: string) { const g = this.g; g.fillStyle = fill; g.beginPath(); trace(g, d); g.fill() }

  /** `side` is where the light comes from (1 the figure's left), `bold` thickens the lines when the face is small on the screen, `turn` is how far the head is turned from us (-1 to 1, over 0 when we see more of its left), `small` leaves out what would only be dirt at that size. */
  draw(f: Feeling, t: Traits, look: P = [0, 0], burn = 0, side = 1, bold = 1, turn = 0, small = false) {
    const key = JSON.stringify([f, t, look, burn, side, bold, turn, small, light.shade.value.getHex(), light.duskK.value], (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)); if (key === this.last) return; this.last = key; this.bold = bold; this.small = small; this.dusk = tint(t.skin)
    const g = this.g, k = this.k; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, -k, g.canvas.width / 2, PLATE.top * k); g.lineJoin = g.lineCap = 'round'
    this.planes(f, t, side)
    for (const s of [1, -1] as const) { g.save(); g.translate(s * t.eyeX, 0); g.scale(s * t.size, t.size); this.eye(f, t, [look[0] * s, look[1]], burn); g.restore() }
    for (const s of [1, -1] as const) { g.save(); g.scale(s, 1); this.brow(f, t); g.restore() }
    this.nose(f, t, side, turn); this.mouth(f, t, side); if (f.sweat > .3) this.sweat(f, side)
    this.texture.needsUpdate = true
  }

  /** Flat shadows with a hard edge: the fringe on the brow, a wedge beside the nose, the cheek away from the light. The near cheek stays empty. */
  private planes(f: Feeling, t: Traits, side: number) {
    const g = this.g, n = t.nose, c = this.dusk
    if (f.gloom > .02) { const d = g.createLinearGradient(0, n * .35, 0, t.lip - .6); d.addColorStop(0, 'rgba(26,12,20,.66)'); d.addColorStop(1, 'rgba(26,12,20,0)'); g.globalAlpha = f.gloom; g.fillStyle = d; g.fillRect(-9, t.lip - 1, 18, 16); g.globalAlpha = 1 }
    const rest = (1 - f.split) * (.45 + .55 * t.frame); if (rest > .05) { g.save(); g.scale(-side, 1); g.globalAlpha = rest
      this.shape(t.shorn ? ['M', 9, 7, 'L', 5.4, 5.4, 'L', 4.9, 2.4, 'L', 5.5, .6, 'L', 5.15, -1.2, 'L', 4.35, -2.5, 'L', 4.9, n - .2, 'L', 3.7, t.lip - .6, 'L', 2.7, t.chin + .9, 'L', 2.2, t.chin - .6, 'L', 9, t.chin - .6, 'Z'] : ['M', -9, 7, 'L', -6.6, 3.0, 'L', -5.6, 3.9, 'L', -4.4, 2.35, 'L', -3.5, 3.5, 'L', -2.3, 2.55, 'L', -1.5, 3.7, 'L', -.3, 2.2, 'L', .7, 3.4, 'L', 1.9, 2.0, 'L', 2.9, 3.0, 'L', 4.2, 1.7, 'L', 5.0, 2.4, 'L', 5.5, .6, 'L', 5.15, -1.2, 'L', 4.35, -2.5, 'L', 4.9, n - .2, 'L', 3.7, t.lip - .6, 'L', 2.7, t.chin + .9, 'L', 2.2, t.chin - .6, 'L', 9, t.chin - .6, 'L', 9, 7, 'Z'], c)
      if (!this.small) this.shape(['M', .16, 1.15, 'L', 1.02, .62, 'L', .62, -.35, 'L', .40, n * .52, 'L', .16, n * .60, 'Z'], c); g.restore() }
    if (f.split > .02) { g.save(); g.scale(-side, 1); g.globalAlpha = .84 * f.split; this.shape(['M', 9, 7, 'L', .9, 7, 'L', .35, 1.6, 'L', .62, .2, 'L', .30, n * .55, 'L', 1.05, n - .1, 'L', .1, n - .5, 'L', 1.9, t.lip + .4, 'L', 1.5, t.lip - 1.4, 'L', 2.3, t.chin - .5, 'L', 9, t.chin, 'Z'], c)
      this.shape(['M', 2.2, -1.15, 'L', 4.9, -1.35, 'L', 3.7, n * .62, 'L', 2.5, n + .2, 'Z'], t.skin); g.restore() }   // one patch of light left on the dark cheek
    if (f.tired > .2) for (const s of [1, -1]) { g.save(); g.scale(s, 1); g.globalAlpha = .55 * f.tired; this.shape(['M', t.eyeX - 1.5, -.75, 'C', t.eyeX - .6, -1.45, t.eyeX + .7, -1.45, t.eyeX + 1.6, -.62, 'C', t.eyeX + .6, -.95, t.eyeX - .6, -.98, t.eyeX - 1.5, -.75], c); g.restore() }
  }

  /** A long, low eye: a heavy upper lid that cuts the iris, almost nothing below. */
  private eye(f: Feeling, t: Traits, look: P, burn: number) {
    const g = this.g, sharp = t.sharp, w = 1 - t.frame, lid = Math.min(2.2, Math.max(0, f.lid)), angry = Math.max(0, -f.browIn)
    const I: P = [-1.30, -.20 - .05 * sharp], O: P = [1.42, .06 + .14 * sharp], floor = -.42 - .05 * w + f.low * .24
    const up = (h: number) => floor + (h - floor) * lid   // both lids are curves between the same two corners; shutting the eye brings the upper one down
    const U: P[] = [I, [-.80, up(.46 + .20 * w - angry * .22)], [.52, up(.70 + .26 * w - angry * .06)], O], L: P[] = [O, [.98, floor - .10], [-.34, floor - .14], I]
    if (lid > .12) {
      g.save(); g.beginPath(); trace(g, ['M', ...I, 'C', ...U[1]!, ...U[2]!, ...U[3]!, 'C', ...L[1]!, ...L[2]!, ...L[3]!, 'Z']); g.clip()
      g.fillStyle = '#eceef4'; g.fillRect(-2, -2, 4, 4.4)
      const r = (.51 + .08 * w) * f.iris, ry = r * 1.22, cx = -.02 + look[0] * .62, cy = .03 + look[1] * .26 + (lid > 1.4 ? .06 : 0), disc = (x: number, y: number, a: number, b: number, c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill() }
      disc(cx, cy, r, ry, mixHex(t.iris, '#05060f', .88))
      const c = g.createLinearGradient(0, cy + ry, 0, cy - ry); c.addColorStop(.15, mixHex(t.iris, '#0a0d24', .84)); c.addColorStop(.62, mixHex(t.iris, '#101a44', .60)); c.addColorStop(1, mixHex(t.iris, '#ffffff', .12)); disc(cx, cy, r * .86, ry * .88, c)
      disc(cx, cy, r * (f.iris < .7 ? .46 : .36), ry * (f.iris < .7 ? .46 : .42), '#04040a')
      if (burn > .01) { g.globalAlpha = Math.min(1, burn); g.fillStyle = mixHex(t.iris, '#ffffff', .80); g.fillRect(-2, -2, 4, 4.4); disc(cx, cy, r * 1.05, ry * 1.05, mixHex(t.iris, '#ffffff', .18)); disc(cx, cy, r * .80, ry * .80, mixHex(t.iris, '#ffffff', .52)); disc(cx, cy, r * .28, ry * .30, mixHex(t.iris, '#0a2a5a', .45)); g.globalAlpha = 1 }
      g.save(); g.translate(0, -.15 * Math.min(1, lid)); g.fillStyle = `rgba(24,22,52,${.42 * (1 - burn)})`; g.beginPath(); trace(g, ['M', -2, 3, 'L', ...I, 'C', ...U[1]!, ...U[2]!, ...U[3]!, 'L', 2.4, 3, 'Z']); g.fill(); g.restore()   // the lid's own shadow
      if (!this.small && burn < .6) { g.save(); g.translate(cx - r * .62, cy + ry * .22); g.rotate(-.16); disc(0, 0, r * .36, r * .11, '#ffffff'); g.restore(); disc(cx + r * .30, cy - ry * .52, r * .20, r * .10, mixHex(t.iris, '#ffffff', .72)) }
      g.restore()
    }
    const ink = burn > .5 ? mixHex(t.iris, INK, .72) : INK, thick = .155 + .035 * w, peak = lid > 1.4 ? .75 : 1
    this.line([[I[0] - .13, I[1] - .12], [-.80, U[1]![1] + .05], [.52, U[2]![1] + .06], [O[0] + .03, O[1] + .02]], s => thick * peak * (.22 + 1.0 * Math.sin(Math.min(1, s * .74 + .02) * Math.PI * .66)) * 1.15, ink)
    const e = .30 + .16 * w; this.shape(['M', O[0] - .42, O[1] + .20 * Math.min(1, lid) + .02, 'C', O[0] - .06, O[1] + .15, O[0] + .16, O[1] + .06, O[0] + e, O[1] + .02 + .10 * sharp, 'C', O[0] + .10, O[1] - .06, O[0] - .02, O[1] - .10, O[0] - .10, O[1] - .08, 'Z'], ink)   // the wing
    this.line([O, [1.24, O[1] - .16], [1.06, floor + .10], [.62, floor - .07]], s => .075 * (1 - s) ** .7, ink)
    if (this.small) return
    if (lid > .5) this.line([[-.72, U[1]![1] + .20], [-.28, U[2]![1] + .16], [.62, U[2]![1] + .20], [1.30, O[1] + .34]], s => .036 * Math.sin(Math.PI * Math.min(1, s * 1.05)), 'rgba(30,14,22,.80)')
    this.line([[-.62, floor - .02], [-.40, floor - .06], [-.20, floor - .08], [.06, floor - .10]], s => .032 * Math.sin(Math.PI * s), 'rgba(30,14,22,.75)')
    if (f.strain > .3 || f.tired > .5) for (const [x, y, l] of [[.30, -.26, .72], [.55, -.40, .52]] as const) this.line([[x, floor + y], [x + l * .3, floor + y + .02], [x + l * .7, floor + y + .07], [x + l, floor + y + .16]], s => .036 * Math.sin(Math.PI * s), 'rgba(40,16,24,.75)')
    if (f.low > .3) this.line([[-.95, floor - .16], [-.6, floor - .28], [-.2, floor - .32], [.2, floor - .30]], s => .036 * Math.sin(Math.PI * s), 'rgba(40,16,24,.7)')
  }

  /** One stroke, close over the eye: a point at the nose, thickest a quarter of the way, a long tail. */
  private brow(f: Feeling, t: Traits) {
    const k = t.size / 1.42, x0 = 1.22 - f.knit * .30, x1 = t.eyeX + 2.45 * k, y = 1.20 + .20 * (1 - t.frame) + Math.max(0, f.lid - 1.2) * .55, a = y + f.browIn, b = y + .42 + f.browOut, w = t.brow * (.22 + .18 * t.frame) * Math.min(1.5, this.bold), mid = Math.max(a, b) * .45 + (a + b) * .275 + .20
    this.shape(['M', x0, a - w * .30, 'C', x0 + .25, a + w * .55, x0 + .7, a + (mid - a) * .35 + w * .70, x0 + 1.15, a + (mid - a) * .62 + w * .52, 'C', x0 + 2.0, mid + w * .42, x1 - 1.3, mid + w * .14, x1, b - .12, 'C', x1 - 1.4, mid - w * .18, x0 + 2.0, mid - w * .42, x0 + 1.15, a + (mid - a) * .58 - w * .50, 'C', x0 + .75, a + (mid - a) * .30 - w * .45, x0 + .3, a - w * .45, x0, a - w * .30], mixHex(t.hair, INK, .62))
    if (this.small || f.knit <= .5) return
    this.line([[.34, a + .75], [.24, a + .35], [.30, a - .05], [.52, a - .35]], s => .055 * f.knit * Math.sin(Math.PI * s), 'rgba(40,16,24,.85)')
    if (f.strain > .3) this.line([[.92, a - .42], [1.02, a - .62], [.98, a - .85], [.82, a - 1.05]], s => .05 * f.strain * Math.sin(Math.PI * s), 'rgba(40,16,24,.75)')
  }

  /** From the front two short strokes; from the side one line down the far edge and a flat shadow beside it. No nostrils. */
  private nose(f: Feeling, t: Traits, side: number, turn: number) {
    const n = t.nose, c = 'rgba(34,14,20,.90)', far = turn > 0 ? -1 : 1, g = this.g, side2 = Math.abs(turn) > .2
    if (!f.split) { g.save(); g.scale(-side, 1); g.globalAlpha = .9; this.shape(side2 && far === side ? ['M', .12, n * .50, 'L', .95, n + .25, 'L', .15, n - .22, 'Z'] : ['M', .10, n * .36, 'C', .34, n * .60, .62, n + .7, .92, n + .22, 'L', .12, n - .28, 'Z'], this.dusk); g.restore() }
    if (this.small) { this.line([[0, n + .5], [far * .04, n + .3], [far * .06, n], [0, n - .2]], s => .07 * Math.sin(Math.PI * s), c); return }
    if (side2) { this.line([[far * .55, .35], [far * .16, n * .30], [far * .24, n * .72], [far * .50, n + .06]], s => .055 * Math.min(1, .35 + s) * Math.min(1, (1 - s) * 6), c); this.line([[far * .50, n + .06], [far * .36, n - .16], [far * .05, n - .28], [-far * .28, n - .22]], s => .06 * (1 - s), c) }
    else { const x = -side * .06; this.line([[x, n * .18], [x, n * .28], [x, n * .40], [x, n * .54]], s => .05 * Math.sin(Math.PI * Math.min(1, s + .15)), c); this.line([[x, n * .74], [x + side * .02, n * .84], [x + side * .03, n * .94], [x, n - .10]], s => .055 * Math.sin(Math.PI * Math.min(1, s + .1)), c) }
    if (f.strain > .5) for (const s of [1, -1]) this.line([[s * 1.05, n + .35], [s * 1.7, n - .1], [s * 2.2, n - .9], [s * (f.wide + .75), t.lip + .3]], q => .05 * f.strain * Math.sin(Math.PI * q), 'rgba(40,16,24,.70)')
  }

  private mouth(f: Feeling, t: Traits, side: number) {
    const g = this.g, lady = 1 - t.frame, W = f.wide * (1 - .10 * lady), y = t.lip, line = 'rgba(28,10,16,.95)', fall = f.open * 2.4, end = (s: number): P => [s * (W + (s === side ? .16 * f.smirk : -.10 * f.smirk)), y + f.corner * (f.corner > 0 ? .62 : .36) + (s === side ? .42 * f.smirk : 0)]
    const A = end(-1), B = end(1), teethCol = '#eef0f5'
    if (lady > .3 && f.teeth < 2) { g.globalAlpha = .45 * lady; this.shape(['M', ...A, 'C', A[0] * .5, y + .22, -.3, y + .30, 0, y + .20, 'C', .3, y + .30, B[0] * .5, y + .22, ...B, 'C', B[0] * .5, y - fall - .55, A[0] * .5, y - fall - .55, ...A], mixHex(t.skin, '#a8404e', .55)); g.globalAlpha = 1 }
    let bottom = y - fall
    if (f.open < .05) {   // shut: one thin line with a gap in it
      const m = y + .10 - f.corner * (f.corner > 0 ? .42 : .10), C: P[] = [A, [A[0] * .45, m], [B[0] * .45, m], B]; this.line(cut(C, 0, .60), s => .085 * (.35 + .65 * Math.min(1, s * 3)), line); this.line(cut(C, .66, 1), s => .085 * (.35 + .65 * Math.min(1, (1 - s) * 3)), line)
    } else if (f.teeth > 1.5 && f.teeth < 2.5) {   // gritted: the lips pull back on one side only
      const q = side, x0 = -q * W * .62, x1 = q * W * 1.05, h = .42 + fall * .55, top: P[] = [[x0, y - .12], [x0 + (x1 - x0) * .35, y + .10], [x0 + (x1 - x0) * .7, y + .26], [x1, y + .30]], low: P[] = [[x1 - q * .10, y + .30 - h], [x0 + (x1 - x0) * .7, y - h * .92], [x0 + (x1 - x0) * .35, y - h * .72], [x0, y - .12]]
      const hole = ['M', ...top[0]!, 'C', ...top[1]!, ...top[2]!, ...top[3]!, 'C', x1 + q * .12, y + .10, x1 + q * .04, y + .42 - h, ...low[0]!, 'C', ...low[1]!, ...low[2]!, ...low[3]!, 'Z'] as (string | number)[]
      this.shape(hole, teethCol); g.save(); g.beginPath(); trace(g, hole); g.clip(); this.shape(['M', x0, y - h * .62, 'C', x0 + (x1 - x0) * .4, y - h * .62, x0 + (x1 - x0) * .7, y - h * .55, x1 + q, y - h * .28, 'L', x1 + q, y - 3, 'L', x0, y - 3, 'Z'], '#bcc3d4'); this.shape(['M', x1 + q * .2, y + .6, 'L', x1 - q * .16, y + .10, 'L', x1 + q * .2, y - h, 'Z'], '#2a1016'); g.restore()
      const m = (s: number): P => { const u = at(top, s), l = at([...low].reverse(), s); return [u[0] * .5 + l[0] * .5, u[1] * .48 + l[1] * .52] }; if (!this.small) this.line([m(.10), m(.38), m(.62), m(.94)], s => .042 * Math.min(1, 4 * (1 - s)), 'rgba(40,34,56,.85)')
      this.line(top, s => .05 + .05 * s, line); this.line([[x1, y + .30], [x1 + q * .12, y + .10], [x1 + q * .04, y + .42 - h], low[0]!], () => .07, line); this.line(low, s => .075 * (1 - s) + .02, line); this.line([[x1 + q * .26, y + .52], [x1 + q * .44, y + .25], [x1 + q * .44, y - .1], [x1 + q * .28, y - .42]], s => .05 * Math.sin(Math.PI * s) * f.strain, line); bottom = y - h
    } else {
      const top = y + .12 + f.open * .16, sk = side * .10, hole = ['M', ...A, 'C', A[0] * .55 + sk, top + .06, B[0] * .55 + sk, top + .06, ...B, 'C', B[0] * 1.02, y - fall * .55, B[0] * .72 + sk, bottom, sk, bottom, 'C', A[0] * .72 + sk, bottom, A[0] * 1.02, y - fall * .55, ...A] as (string | number)[]
      g.save(); g.beginPath(); trace(g, hole); g.clip(); g.fillStyle = '#3a151c'; g.fillRect(-4, bottom - 1, 8, fall + 3)
      if (f.teeth > 2.5) {   // both rows, with the gums
        g.fillStyle = '#b9584f'; g.fillRect(-4, bottom - 1, 8, fall + 3); const mid = (top + bottom) / 2, up_ = top - .16, lo = bottom + .10
        for (const [e, d] of [[up_, 1], [lo, -1]] as const) { g.fillStyle = d > 0 ? teethCol : '#d3d8e4'; g.beginPath(); let x = -W * 1.05; g.moveTo(x, mid); for (const q of [.26, .30, .34, .40, .40, .34, .30, .26]) { const u = q * W * .807; g.bezierCurveTo(x + u * .05, e - d * .02, x + u * .95, e - d * .02, x + u, mid + (e - mid) * .72); x += u } g.lineTo(W * 1.05, mid); g.closePath(); g.fill() }
        if (!this.small) { g.strokeStyle = 'rgba(48,40,62,.80)'; g.lineWidth = .04; g.beginPath(); g.moveTo(-W * 1.05, mid + .04); let x = -W * 1.05; for (const q of [.26, .30, .34, .40, .40, .34, .30, .26]) { const u = q * W * .807; g.lineTo(x + u * .5, mid - .05); g.lineTo(x + u, mid + .05); x += u } g.stroke() }
      } else {
        if (f.open > .35) { g.fillStyle = '#a9565c'; g.beginPath(); g.ellipse(sk, bottom + fall * .06, W * .62, fall * .36, 0, 0, 7); g.fill() }
        if (f.teeth >= .5) { const d = Math.min(.46, .12 + fall * .26); this.shape(['M', A[0] * .90, A[1] + .5, 'L', A[0] * .86, A[1] - d * .35, 'C', A[0] * .5, top - d, B[0] * .5, top - d, B[0] * .86, B[1] - d * .35, 'L', B[0] * .90, B[1] + .5, 'Z'], teethCol); if (f.open > .8) this.shape(['M', -W * .62 + sk, bottom - .3, 'L', -W * .55 + sk, bottom + .30, 'C', -W * .3, bottom + .20, W * .3, bottom + .20, W * .55 + sk, bottom + .30, 'L', W * .62 + sk, bottom - .3, 'Z'], '#ccd2df') }
      }
      g.restore()
      this.line([A, [A[0] * .55 + sk, top + .06], [B[0] * .55 + sk, top + .06], B], s => .055 + .05 * Math.sin(Math.PI * s), line); this.line([A, [A[0] * 1.02, y - fall * .55], [A[0] * .72 + sk, bottom], [sk, bottom]], s => .065 * (1 - s) + .02, line); this.line([[sk, bottom], [B[0] * .72 + sk, bottom], [B[0] * 1.02, y - fall * .55], B], s => .02 + .065 * s, line)
    }
    if (!this.small) { const u = bottom - .62 - (f.open < .05 ? .30 : 0), v = .55 + .12 * f.open, o = side * .12; this.line([[o - v, u + .04], [o - v * .3, u - .04], [o + v * .3, u - .04], [o + v, u + .05]], s => .062 * Math.sin(Math.PI * s), 'rgba(40,16,24,.80)') }
    if (f.smirk > .3 && !this.small) this.line([[B[0] * side > 0 ? B[0] + side * .10 : A[0] + side * .10, (side > 0 ? B[1] : A[1]) + .22], [side * (W + .42), y + .56], [side * (W + .48), y + .30], [side * (W + .36), y + .02]], s => .05 * Math.sin(Math.PI * s), line)
  }
  private sweat(f: Feeling, side: number) {
    const g = this.g; for (const [x, y, k] of [[-5.2, 2.2, 1], [-5.6, -2.4, .8], [4.9, -1.2, .7]] as const) { if (k > f.sweat + .3) continue; g.save(); g.translate(x * side, y); g.scale(k, k); this.shape(['M', 0, .62, 'C', .12, .2, .30, 0, .28, -.22, 'C', .26, -.48, -.26, -.48, -.28, -.22, 'C', -.30, 0, -.12, .2, 0, .62], 'rgba(214,240,255,.92)'); g.strokeStyle = 'rgba(40,40,96,.85)'; g.lineWidth = .05; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-.09, -.16, .06, .10, 0, 0, 7); g.fill(); g.restore() }
  }
}
/** The stretch of a curve between two points along it. */
const cut = (p: P[], a: number, b: number): P[] => { const A = at(p, a), B = at(p, b), e = (t: number): P => { const h = .001, q = at(p, Math.min(1, t + h)), r = at(p, Math.max(0, t - h)), k = (b - a) / 3 / (Math.min(1, t + h) - Math.max(0, t - h)); return [(q[0] - r[0]) * k, (q[1] - r[1]) * k] }, x = e(a), z = e(b); return [A, [A[0] + x[0], A[1] + x[1]], [B[0] - z[0], B[1] - z[1]], B] }
/** Skin in shadow, by the same sum as skinDusk in ink.ts, so that a painted shadow meets a lit one without a seam. */
const tint = (h: string) => { const c = new Color(h), s = light.shade.value, k = light.duskK.value, m = (a: number, b: number) => a + (b * 1.7 - a) * k; return `#${c.setRGB(c.r * m(.66, s.r), c.g * m(.52, s.g), c.b * m(.55, s.b)).getHexString()}` }
const at = (p: P[], t: number): P => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p[0]![0] + b * p[1]![0] + c * p[2]![0] + d * p[3]![0], a * p[0]![1] + b * p[1]![1] + c * p[2]![1] + d * p[3]![1]] }
function trace(g: CanvasRenderingContext2D, d: (string | number)[]) {
  for (let i = 0; i < d.length;) { const c = d[i++], n = (k: number) => d[i + k] as number; if (c === 'M') { g.moveTo(n(0), n(1)); i += 2 } else if (c === 'L') { g.lineTo(n(0), n(1)); i += 2 } else if (c === 'C') { g.bezierCurveTo(n(0), n(1), n(2), n(3), n(4), n(5)); i += 6 } else g.closePath() }
}
