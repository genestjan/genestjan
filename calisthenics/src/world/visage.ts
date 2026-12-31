/**
 * The face, drawn as line art on a small picture that lies on the front of the head: lids, lashes, iris, brows, nose, lips, teeth, tongue.
 * Lengths are centimetres on the head, from the middle of the eyes; x is the figure's left, y is up.
 * A feeling is a handful of numbers, so one face can move into another.
 */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'

export interface Feeling {
  /** height of the brows at the nose and at the temple, cm */ browIn: number; browOut: number; /** brows drawn together, 0 to 1 */ knit: number
  /** upper lid: 0 shut, 1 at ease, 1.35 wide. Lower lid: 0 at ease, 1 pushed up */ lid: number; low: number
  /** size of the iris, 1 at ease */ iris: number
  /** mouth: half its width, corners up or down (-1 to 1), how far it is open, teeth (0 none, 1 the upper row, 2 clenched), one side pulled up */ wide: number; corner: number; open: number; teeth: number; smirk: number
  /** jaw dropped, 0 to 1 */ jaw: number; /** lines of effort beside the nose and mouth */ strain: number; /** shadows under the eyes */ tired: number; /** drops of sweat */ sweat: number
}
const CALM: Feeling = { browIn: 0, browOut: 0, knit: .15, lid: .92, low: .1, iris: 1, wide: 1.45, corner: -.12, open: 0, teeth: 0, smirk: 0, jaw: 0, strain: 0, tired: 0, sweat: 0 }
const like = (p: Partial<Feeling>): Feeling => ({ ...CALM, ...p })
export const FEELINGS = {
  calm: CALM,
  focus: like({ browIn: -.34, browOut: .16, knit: .6, lid: .78, low: .32, iris: .95, corner: -.25, wide: 1.4 }),
  grit: like({ browIn: -.55, browOut: .3, knit: 1, lid: .72, low: .6, iris: .88, wide: 1.55, corner: -.75, open: .40, teeth: 2, jaw: .15, strain: 1 }),
  shout: like({ browIn: -.62, browOut: .4, knit: 1, lid: 1, low: .45, iris: .8, wide: 1.6, corner: -.1, open: 1, teeth: 1, jaw: 1, strain: .9 }),
  shock: like({ browIn: .5, browOut: .3, knit: .1, lid: 1.3, low: -.15, iris: .62, wide: .95, corner: -.2, open: .55, jaw: .6 }),
  fear: like({ browIn: .55, browOut: -.12, knit: .7, lid: 1.18, low: .1, iris: .7, wide: 1.5, corner: -.7, open: .22, teeth: 2, jaw: .2, sweat: 1 }),
  pain: like({ browIn: -.3, browOut: -.05, knit: 1, lid: .16, low: .85, wide: 1.7, corner: -.5, open: .38, teeth: 2, jaw: .2, strain: 1, sweat: .6 }),
  tired: like({ browIn: .16, browOut: -.12, knit: .2, lid: .58, low: .12, wide: 1.1, corner: -.25, open: .3, jaw: .35, tired: 1, sweat: 1 }),
  smile: like({ browIn: .12, browOut: .18, knit: 0, lid: .8, low: .5, wide: 1.75, corner: .75 }),
  laugh: like({ browIn: .3, browOut: .3, knit: 0, lid: .06, low: 1, wide: 1.85, corner: .8, open: .7, teeth: 1, jaw: .7 }),
  smirk: like({ browIn: -.25, browOut: .3, knit: .3, lid: .76, low: .35, wide: 1.55, corner: .1, smirk: 1 }),
  sad: like({ browIn: .5, browOut: -.25, knit: .4, lid: .68, low: .2, wide: 1.2, corner: -.7 }),
  doubt: like({ browIn: -.1, browOut: .3, knit: .4, lid: .76, low: .2, wide: 1.15, corner: -.4 }),
} satisfies Record<string, Feeling>
export type Mood = keyof typeof FEELINGS
export const blend = (a: Feeling, b: Feeling, k: number): Feeling => { const o = {} as Feeling; for (const n in a) { const q = n as keyof Feeling; o[q] = q === 'teeth' ? (k < .5 ? a[q] : b[q]) : a[q] + (b[q] - a[q]) * k } return o }

/** What does not change with a feeling: whose face it is. */
export interface Traits { eyeX: number; nose: number; lip: number; chin: number; size: number; sharp: number; brow: number; iris: string; hair: string; skin: string; /** 0 a woman's face as drawings have it, 1 a man's */ frame: number }
type P = [number, number]
const INK = '#0d0817', mixHex = (a: string, b: string, k: number) => { const n = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), p = n(a), q = n(b); return `rgb(${p.map((x, i) => Math.round(x + (q[i]! - x) * k)).join(',')})` }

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
  private bold = 1
  private shape(d: (string | number)[], fill: string) { const g = this.g; g.fillStyle = fill; g.beginPath(); trace(g, d); g.fill() }

  /** `side` is where the light comes from (1 the figure's left), `bold` thickens the lines when the face is small on the screen. */
  draw(f: Feeling, t: Traits, look: P = [0, 0], burn = 0, side = 1, bold = 1) {
    const key = JSON.stringify([f, t, look, burn, side, bold], (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)); if (key === this.last) return; this.last = key; this.bold = bold
    const g = this.g, k = this.k; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, -k, g.canvas.width / 2, PLATE.top * k); g.lineJoin = g.lineCap = 'round'
    this.planes(f, t, side)
    for (const s of [1, -1] as const) { g.save(); g.translate(s * t.eyeX, 0); g.scale(s * t.size, t.size); this.eye(f, t, [look[0] * s, look[1]], burn); g.restore() }
    for (const s of [1, -1] as const) { g.save(); g.scale(s, 1); this.brow(f, t); g.restore() }
    this.nose(f, t, side); this.mouth(f, t, side); if (f.sweat > .3) this.sweat(f, side)
    this.texture.needsUpdate = true
  }

  /** Flat shadows a painter puts in: eye sockets, the side of the nose, the hollow of the cheek. */
  private planes(f: Feeling, t: Traits, side: number) {
    const g = this.g, sh = 'rgba(74,36,92,.30)', deep = 'rgba(60,28,86,.42)', m = t.frame
    for (const s of [1, -1]) {
      g.save(); g.scale(s, 1)
      this.shape(['M', .75, .15, 'C', 1.0, .95, 2.0, 1.15 + f.browIn * .5, t.eyeX + 1.2, 1.1, 'C', t.eyeX + .4, .95, t.eyeX - .8, .85, t.eyeX - 1.35, .1, 'C', 1.2, -.15, .95, -.2, .75, .15], s === side ? sh : deep)   // under the brow, by the nose
      if (f.tired > .2) this.shape(['M', t.eyeX - 1.2, -.75, 'C', t.eyeX - .5, -1.35, t.eyeX + .6, -1.35, t.eyeX + 1.3, -.65, 'C', t.eyeX + .5, -1.05, t.eyeX - .5, -1.05, t.eyeX - 1.2, -.75], `rgba(70,30,90,${.34 * f.tired})`)
      // the hollow under the cheekbone, on the dark side: a blade that starts at the ear and dies before the mouth. Hatching when the face strains.
      if (s !== side) this.shape(['M', 8.6, t.nose + 1.9, 'C', 6.6, t.nose + .7, 4.9, t.nose - .3, 3.5, t.lip + .1, 'C', 4.7, t.lip + .35, 6.0, t.lip + .5, 8.6, t.lip + 1.1, 'Z'], `rgba(80,34,94,${.16 + .14 * m})`)
      for (let i = 0; i < 4 && (f.strain > .3 || m > .5); i++) this.line([[4.7 + i * .42, t.nose - .1 + i * .22], [4.5 + i * .42, t.nose - .5 + i * .2], [4.2 + i * .42, t.nose - .9 + i * .2], [3.95 + i * .42, t.nose - 1.25 + i * .22]], q => .045 * Math.sin(Math.PI * q), `rgba(60,20,52,${.25 + .45 * f.strain})`)
      g.restore()
    }
    g.save(); g.scale(-side, 1)   // the dark side of the nose, one clean triangle, and the shadow it throws
    this.shape(['M', .18, .55, 'C', .62, .1, .52, -1.2, .62, t.nose + 1.15, 'C', 1.15, t.nose + .55, 1.12, t.nose + .1, .62, t.nose - .05, 'C', .25, t.nose - .1, .05, t.nose + .1, .1, t.nose + .5, 'C', .3, t.nose + 1.6, .22, -1, .18, .55], 'rgba(74,34,92,.34)')
    this.shape(['M', .75, t.nose - .02, 'L', -.35, t.nose - .16, 'L', .32, t.nose - .85, 'Z'], 'rgba(74,34,92,.30)'); g.restore()
  }

  private eye(f: Feeling, t: Traits, look: P, burn: number) {
    const g = this.g, sharp = t.sharp, m = t.frame, lid = Math.min(1.4, Math.max(0, f.lid)), tall = 1.12 - .34 * m
    const I: P = [-1.32, -.26 - .06 * sharp], O: P = [1.46, .10 + .20 * sharp], floor = -.50 * tall + f.low * .26, angry = Math.max(0, -f.browIn)
    // both lids are curves between the same two corners; shutting the eye brings the upper one down to the lower
    const up = (h: number): P => [0, floor + (h - floor) * lid]
    const U: P[] = [I, [-.86, up(.52 * tall + .22 - angry * .34)[1]], [.34, up(1.06 * tall + .10 - angry * .16)[1]], O], L: P[] = [O, [.92, floor - .16], [-.36, floor - .20], I]
    const open = ['M', ...I, 'C', ...U[1]!, ...U[2]!, ...U[3]!, 'C', ...L[1]!, ...L[2]!, ...L[3]!, 'Z'] as (string | number)[]
    if (lid > .12) {
      g.save(); g.beginPath(); trace(g, open); g.clip()
      const w = g.createLinearGradient(0, .8, 0, -.7); w.addColorStop(0, '#a9a6cf'); w.addColorStop(.42, '#e9eaf6'); w.addColorStop(1, '#ffffff'); g.fillStyle = w; g.fillRect(-2, -1.6, 4, 3.4)
      const r = .66 * f.iris * (1.12 - .14 * m), cx = -.02 + look[0] * .42, cy = .02 + look[1] * .28, ry = r * 1.16, disc = (x: number, y: number, a: number, b: number, c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill() }
      disc(cx, cy, r, ry, mixHex(t.iris, '#080414', .82))
      const c = g.createLinearGradient(0, cy + ry, 0, cy - ry); c.addColorStop(0, mixHex(t.iris, '#0a0620', .82)); c.addColorStop(.45, mixHex(t.iris, '#101030', .30)); c.addColorStop(1, mixHex(t.iris, '#ffffff', .42)); disc(cx, cy, r * .88, ry * .90, c)
      g.save(); g.beginPath(); g.ellipse(cx, cy, r * .86, ry * .88, 0, 0, 7); g.clip()   // the threads of the iris
      g.strokeStyle = mixHex(t.iris, '#ffffff', .55); g.lineWidth = .022; g.globalAlpha = .55; g.beginPath(); for (let i = 0; i < 15; i++) { const a = Math.PI * (1.08 + .84 * i / 14); g.moveTo(cx + Math.cos(a) * r * .48, cy + Math.sin(a) * ry * .48); g.lineTo(cx + Math.cos(a) * r * (.74 + .1 * (i % 3)), cy + Math.sin(a) * ry * (.74 + .1 * (i % 3))) } g.stroke(); g.globalAlpha = 1
      disc(cx, cy - ry * .72, r * .62, ry * .26, mixHex(t.iris, '#ffffff', .72)); g.restore()
      disc(cx, cy + .01, r * .34, ry * .40, '#07040f'); g.strokeStyle = mixHex(t.iris, '#ffffff', .4); g.lineWidth = .03; g.beginPath(); g.ellipse(cx, cy + .01, r * .42, ry * .48, 0, 0, 7); g.stroke()
      if (burn > .01) { g.globalAlpha = Math.min(1, burn); const b = g.createRadialGradient(cx, cy, 0, cx, cy, 1.9); b.addColorStop(0, '#ffffff'); b.addColorStop(.42, mixHex(t.iris, '#ffffff', .75)); b.addColorStop(1, mixHex(t.iris, '#ffffff', .15)); g.fillStyle = b; g.fillRect(-2, -1.6, 4, 3.4); g.globalAlpha = 1 }
      // the lid throws a shadow on the ball of the eye
      g.save(); g.translate(0, -.30 * Math.min(1, lid)); g.fillStyle = `rgba(28,16,66,${.52 * (1 - burn)})`; g.beginPath(); trace(g, ['M', -2, 3, 'L', ...I, 'C', ...U[1]!, ...U[2]!, ...U[3]!, 'L', 2.4, 3, 'Z']); g.fill(); g.restore()
      if (burn < .6) { disc(cx - .20, cy + ry * .40, r * .24, r * .30, '#ffffff'); disc(cx + .24, cy - ry * .42, r * .10, r * .12, '#ffffff') }
      g.fillStyle = 'rgba(214,120,130,.75)'; g.beginPath(); g.ellipse(I[0] + .10, I[1] + .02, .11, .07, 0, 0, 7); g.fill(); g.restore()
    }
    const ink = burn > .5 ? mixHex(t.iris, INK, .55) : INK, thick = .17 + .05 * (1 - m)
    // upper lashes: thin at the nose, heavy past the middle, running out in a wing with two loose points
    this.line([[I[0] - .16, I[1] - .10], [-.84, U[1]![1] + .05], [.36, U[2]![1] + .07], [O[0] + .02, O[1] + .02]], s => thick * (.30 + .95 * Math.sin(Math.min(1, s * .78 + .04) * Math.PI * .62)) * 1.15, ink)
    const wing = .34 + .16 * (1 - m); this.shape(['M', O[0] - .55, O[1] + .28 * lid + .02, 'C', O[0] - .1, O[1] + .18, O[0] + .2, O[1] + .06, O[0] + wing, O[1] + .20 * sharp - .02, 'C', O[0] + .12, O[1] - .08, O[0] - .02, O[1] - .12, O[0] - .16, O[1] - .04, 'Z'], ink)
    if (lid > .4) this.shape(['M', O[0] - .3, O[1] + .24, 'L', O[0] + wing * .72, O[1] + .40 * sharp, 'L', O[0] - .02, O[1] + .10, 'Z'], ink)
    // the fold above, the lower lashes on the outer side only
    if (lid > .5) this.line([[-1.02, U[1]![1] + .10], [-.55, U[1]![1] + .34], [.45, U[2]![1] + .28], [1.42, O[1] + .40]], s => .055 * Math.sin(Math.PI * Math.min(1, s * 1.05)), 'rgba(40,14,38,.72)')
    this.line([O, [.98, floor - .15], [.30, floor - .20], [-.25, floor - .17]], s => .085 * (1 - s) ** .8, ink); this.shape(['M', 1.12, floor + .30, 'L', 1.30, floor + .02, 'L', .86, floor + .06, 'Z'], ink)
    if (f.low > .3) this.line([[-1.0, floor - .28], [-.4, floor - .46], [.3, floor - .44], [.95, floor - .22]], s => .045 * Math.sin(Math.PI * s) * f.low, 'rgba(60,20,50,.7)')
  }

  private brow(f: Feeling, t: Traits) {
    const x0 = .98 - f.knit * .22, x1 = t.eyeX + 2.15 * t.size, y = 1.12 + .22 * (1 - t.frame), a = y + f.browIn, b = y + .30 + f.browOut, w = t.brow * (.24 + .16 * t.frame), hair = mixHex(t.hair, INK, .55)
    const mid = (a + b) / 2 + .30 + .12 * (1 - t.frame), X = (k: number) => x0 + (x1 - x0) * k
    this.shape(['M', X(0), a - w * .45, 'C', X(.05), a + w * .55, X(.12), a + w * .8, X(.18), a + (mid - a) * .5 + w * .72, 'C', X(.42), mid + w * .55, X(.62), mid + w * .42, X(1), b - .22, 'C', X(.72), mid - w * .15, X(.45), mid - w * .55, X(.22), a + (mid - a) * .42 - w * .42, 'C', X(.12), a - w * .35, X(.06), a - w * .55, X(0), a - w * .45], hair)
    for (let i = 0; i < 5; i++) { const q = X(.02 + i * .07), h = a + (mid - a) * i * .12; this.line([[q, h - w * .45], [q + .08, h], [q + .20, h + w * .4], [q + .34, h + w * .95]], s => .05 * (1 - s), hair) }   // loose hairs at the nose end
    if (f.knit > .55) this.line([[.30, a + .55], [.22, a + .25], [.24, a - .1], [.40, a - .42]], s => .07 * f.knit * Math.sin(Math.PI * s), 'rgba(50,16,44,.8)')
  }

  private nose(f: Feeling, t: Traits, side: number) {
    const g = this.g, n = t.nose, c = 'rgba(44,14,40,.88)'; g.save(); g.scale(-side, 1)
    this.line([[.40, .35], [.30, -.4], [.36, -1.2], [.46, -2.0]], s => .035 * Math.sin(Math.PI * s), 'rgba(60,22,56,.55)')
    this.line([[.52, n + .75], [.86, n + .55], [.98, n + .12], [.66, n - .02]], s => .055 * Math.sin(Math.PI * Math.min(1, s + .12)), c)   // the wing in shadow
    this.line([[.62, n - .02], [.34, n + .12], [.12, n - .20], [-.14, n - .14]], s => .075 * Math.sin(Math.PI * Math.min(1, s + .06)), c); this.shape(['M', .66, n + .02, 'C', .52, n + .20, .32, n + .16, .26, n - .02, 'C', .4, n + .02, .54, n - .02, .66, n + .02], INK)
    this.shape(['M', -.56, n + .02, 'C', -.46, n + .14, -.32, n + .12, -.26, n, 'C', -.36, n + .02, -.46, n - .01, -.56, n + .02], c); g.restore()
    if (f.strain > .3) for (const s of [1, -1]) { this.line([[s * .95, n + .6], [s * 1.5, n + .1], [s * 1.95, n - .7], [s * (f.wide + .55), t.lip + .1]], q => .06 * f.strain * Math.sin(Math.PI * q), 'rgba(60,20,52,.72)'); this.line([[s * .45, .15], [s * .62, -.15], [s * .60, -.45], [s * .42, -.7]], q => .045 * f.strain * Math.sin(Math.PI * q), 'rgba(60,20,52,.6)') }
  }

  private mouth(f: Feeling, t: Traits, side: number) {
    const g = this.g, m = t.frame, W = f.wide * (1.02 - .06 * (1 - m)), y = t.lip, ends = (s: number) => y + f.corner * .34 + (f.smirk && s === side ? .38 * f.smirk : 0), xs = (s: number) => s * (W + (f.smirk && s === side ? .22 * f.smirk : 0))
    const A: P = [xs(-1), ends(-1)], B: P = [xs(1), ends(1)], line = 'rgba(38,10,30,.95)', lipC = mixHex(t.skin, '#8c2f46', .42 + .1 * (1 - m)), fall = f.open * 1.75
    const top = y + .06 + f.open * .22 - f.corner * .10, bottom = y - .06 - fall - f.corner * .12
    // lips: a darker upper one, a soft light on the lower one
    g.globalAlpha = .34 + .30 * (1 - m); this.shape(['M', ...A, 'C', A[0] * .55, top + .20, -.45, top + .36, -.20, top + .34, 'C', -.10, top + .33, -.06, top + .26, 0, top + .26, 'C', .06, top + .26, .10, top + .33, .20, top + .34, 'C', .45, top + .36, B[0] * .55, top + .20, ...B, 'C', B[0] * .5, top + .02, A[0] * .5, top + .02, ...A], lipC)
    this.shape(['M', A[0] * .86, A[1] - .03, 'C', A[0] * .55, bottom - .34, B[0] * .55, bottom - .34, B[0] * .86, B[1] - .03, 'C', B[0] * .5, bottom + .06, A[0] * .5, bottom + .06, A[0] * .86, A[1] - .03], lipC); g.globalAlpha = 1
    if (f.open > .06) {
      const bare = f.teeth > 1.5, sq = bare ? .10 : .30, peak = bare ? .16 : .10   // clenched: the lips pull back square, highest beside the nose
      const hole = ['M', ...A, 'C', A[0] * .80, top + peak + (bare ? .12 : 0), A[0] * .30, top + peak * .6, 0, top, 'C', B[0] * .30, top + peak * .6, B[0] * .80, top + peak + (bare ? .12 : 0), ...B, 'C', B[0] * 1.0, bottom + fall * sq, B[0] * .70, bottom + (bare ? .05 : 0), 0, bottom + (bare ? .10 : 0), 'C', A[0] * .70, bottom + (bare ? .05 : 0), A[0] * 1.0, bottom + fall * sq, ...A] as (string | number)[]
      g.save(); g.beginPath(); trace(g, hole); g.clip(); const d = g.createLinearGradient(0, top, 0, bottom); d.addColorStop(0, '#22060f'); d.addColorStop(1, '#5c1426'); g.fillStyle = d; g.fillRect(-3, bottom - 1, 6, top - bottom + 2)
      if (f.teeth < 1.5) { g.fillStyle = '#c8485c'; g.beginPath(); g.ellipse(0, bottom + fall * .10, W * .56, fall * .34, 0, 0, 7); g.fill(); this.line([[0, bottom + fall * .40], [.02, bottom + fall * .3], [.02, bottom + fall * .2], [0, bottom]], s => .05 * (1 - s), '#8e2438') }
      const teeth = (y0: number, y1: number, shade: string) => { g.fillStyle = shade; g.beginPath(); trace(g, ['M', -W * 1.1, y0 + .3, 'L', -W * .98, y1 + .14, 'C', -W * .5, y1, W * .5, y1, W * .98, y1 + .14, 'L', W * 1.1, y0 + .3, 'Z']); g.fill() }
      if (f.teeth >= 1) {
        const mid = f.teeth > 1.5 ? (top + bottom) / 2 + .02 : top - Math.min(.42, fall * .34)
        if (f.teeth > 1.5) { g.fillStyle = '#dcdcec'; g.fillRect(-3, bottom - .5, 6, mid - bottom + .5) }
        teeth(top, mid, '#f7f6fc'); g.strokeStyle = 'rgba(70,50,90,.75)'; g.lineWidth = .035 * this.bold
        if (f.teeth > 1.5) { g.beginPath(); g.moveTo(-W, mid + .10); g.bezierCurveTo(-W * .5, mid - .02, W * .5, mid - .02, W, mid + .10); g.stroke() }
        g.lineWidth = .022 * this.bold; g.globalAlpha = .55; g.beginPath(); for (const x of [0, .30, .58, .84, 1.08, 1.30]) for (const s of x ? [1, -1] : [1]) { g.moveTo(x * s, top + .2); g.lineTo(x * s * .98, f.teeth > 1.5 ? bottom - .1 : mid + .04) } g.stroke(); g.globalAlpha = 1
        // the canines show: this is a fighter
        g.fillStyle = '#f7f6fc'; if (f.teeth < 1.5) for (const s of [1, -1]) { g.beginPath(); g.moveTo(s * .60, mid + .1); g.lineTo(s * .74, mid - .05); g.lineTo(s * .88, mid + .1); g.fill() }
      }
      g.fillStyle = 'rgba(20,6,24,.45)'; g.beginPath(); trace(g, ['M', -3, top + .5, 'L', -3, top - .02, 'C', -1, top - .13, 1, top - .13, 3, top - .02, 'L', 3, top + .5, 'Z']); g.fill(); g.restore()
      this.line([A, [A[0] * .80, top + peak + (bare ? .12 : 0)], [A[0] * .30, top + peak * .6], [0, top]], s => .06 + .08 * (1 - s), line); this.line([[0, top], [B[0] * .30, top + peak * .6], [B[0] * .80, top + peak + (bare ? .12 : 0)], B], s => .06 + .08 * s, line)
      this.line([A, [A[0] * 1.0, bottom + fall * sq], [A[0] * .70, bottom + (bare ? .05 : 0)], [0, bottom + (bare ? .10 : 0)]], s => .085 * (1 - s) + .03, line); this.line([[0, bottom + (bare ? .10 : 0)], [B[0] * .70, bottom + (bare ? .05 : 0)], [B[0] * 1.0, bottom + fall * sq], B], s => .03 + .085 * s, line)
    } else {
      // shut: heavier at the corners and under the middle of the upper lip, broken in between
      this.line([A, [A[0] * .62, y + .03 - f.corner * .10], [A[0] * .3, y + .06 - f.corner * .1], [-.10, y - .01 - f.corner * .12]], s => .115 * (1 - s * .72), line)
      this.line([B, [B[0] * .62, y + .03 - f.corner * .10], [B[0] * .3, y + .06 - f.corner * .1], [.10, y - .01 - f.corner * .12]], s => .115 * (1 - s * .72), line)
      this.line([[-.42, y + .035 - f.corner * .11], [-.12, y - .05 - f.corner * .12], [.12, y - .05 - f.corner * .12], [.42, y + .035 - f.corner * .11]], s => .085 * Math.sin(Math.PI * s), line)
    }
    for (const s of [1, -1]) { const e = s < 0 ? A : B, u = f.corner + (s === side ? f.smirk * .8 : 0); this.line([[e[0] - s * .04, e[1] + .06], [e[0] + s * .10, e[1] + .10 * u], [e[0] + s * .15, e[1] + .02], [e[0] + s * .12, e[1] - .16 + .30 * Math.max(0, u)]], q => .075 * (1 - q), line) }   // the corner itself
    this.line([[-.62, bottom - .50], [-.2, bottom - .62], [.25, bottom - .62], [.60, bottom - .48]], s => .075 * Math.sin(Math.PI * s), 'rgba(64,22,52,.80)'); this.shape(['M', -.70, bottom - .46, 'C', -.3, bottom - .60, .3, bottom - .60, .70, bottom - .46, 'C', .35, bottom - .95, -.35, bottom - .95, -.70, bottom - .46], 'rgba(74,34,92,.26)')
    if (m > .5) this.line([[-.16, t.chin + .75], [-.05, t.chin + .60], [.08, t.chin + .55], [.18, t.chin + .42]], s => .045 * Math.sin(Math.PI * s), 'rgba(64,22,52,.45)')
  }
  private sweat(f: Feeling, side: number) {
    const g = this.g; for (const [x, y, k] of [[-5.2, 2.2, 1], [-5.6, -2.4, .8], [4.9, -1.2, .7]] as const) { if (k > f.sweat + .3) continue; g.save(); g.translate(x * side, y); g.scale(k, k); this.shape(['M', 0, .62, 'C', .12, .2, .30, 0, .28, -.22, 'C', .26, -.48, -.26, -.48, -.28, -.22, 'C', -.30, 0, -.12, .2, 0, .62], 'rgba(214,240,255,.92)'); g.strokeStyle = 'rgba(40,40,96,.85)'; g.lineWidth = .05; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-.09, -.16, .06, .10, 0, 0, 7); g.fill(); g.restore() }
  }
}
const at = (p: P[], t: number): P => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p[0]![0] + b * p[1]![0] + c * p[2]![0] + d * p[3]![0], a * p[0]![1] + b * p[1]![1] + c * p[2]![1] + d * p[3]![1]] }
function trace(g: CanvasRenderingContext2D, d: (string | number)[]) {
  for (let i = 0; i < d.length;) { const c = d[i++], n = (k: number) => d[i + k] as number; if (c === 'M') { g.moveTo(n(0), n(1)); i += 2 } else if (c === 'L') { g.lineTo(n(0), n(1)); i += 2 } else if (c === 'C') { g.bezierCurveTo(n(0), n(1), n(2), n(3), n(4), n(5)); i += 6 } else g.closePath() }
}
