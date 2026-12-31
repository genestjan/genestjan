/** Pictures with nobody in them, painted straight onto a canvas: flat shapes, torn edges, one strong light. `t` is seconds, so they can move. */
export type Painting = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void

const rnd = (i: number, k = 1) => { const x = Math.sin((i + 1) * 12.9898 * k + k * 4.1) * 43758.5453; return x - Math.floor(x) }
const wave = (x: number, k: number) => Math.sin(x * 1.7 + k) * .5 + Math.sin(x * 3.9 + k * 2.3) * .3 + Math.sin(x * 8.3 + k * 5.1) * .2
const fill = (g: CanvasRenderingContext2D, w: number, h: number, ...stops: string[]) => { const s = g.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => s.addColorStop(i / Math.max(1, stops.length - 1), c)); g.fillStyle = s; g.fillRect(0, 0, w, h) }
const glow = (g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, k = 1) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, colour); s.addColorStop(1, 'transparent'); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore() }
/** Everything above (or below) a torn line. */
function torn(g: CanvasRenderingContext2D, w: number, h: number, y: (x: number) => number, colour: string, top = true) { g.fillStyle = colour; g.beginPath(); g.moveTo(0, top ? 0 : h); for (let i = 0; i <= 60; i++) g.lineTo(w * i / 60, y(i / 60)); g.lineTo(w, top ? 0 : h); g.fill() }
/** A row of houses. Lights are few: people save power here. */
function skyline(g: CanvasRenderingContext2D, w: number, base: number, size: number, colour: string, seed: number, lit = '', edge = '') {
  let x = -size * .3; for (let i = 0; x < w; i++) {
    const a = size * (.35 + .55 * rnd(i, seed)), b = size * (.5 + 1.5 * rnd(i, seed + 2)), y = base - b; g.fillStyle = colour; g.fillRect(x, y, a, b + size); const k = rnd(i, seed + 4)
    if (k > .6) { g.fillRect(x + a * .3, y - size * .22, a * .05, size * .22); g.fillRect(x + a * .2, y - size * .10, a * .28, size * .03) } else if (k < .3) g.fillRect(x + a * .55, y - size * .14, a * .3, size * .15)
    if (edge) { g.fillStyle = edge; g.fillRect(x + a - size * .018, y, size * .018, b) }
    if (lit) for (let r = 0; r < b / (size * .15) - 1; r++) for (let c = 0; c < 4; c++) if (rnd(i * 31 + r * 7 + c, seed + 6) > .80) { g.fillStyle = lit; g.fillRect(x + a * (.12 + c * .22), y + size * (.09 + r * .15), a * .11, size * .07) }
    x += a * (1.02 + .1 * rnd(i, seed + 9))
  }
}
const ash = (g: CanvasRenderingContext2D, w: number, h: number, t: number, n: number, colour: string, up = 1) => { g.fillStyle = colour; for (let i = 0; i < n; i++) { const s = w * (.002 + .005 * rnd(i, 3)), y = ((rnd(i, 5) - up * t * (.02 + .05 * rnd(i, 7))) % 1 + 1) % 1, x = rnd(i, 9) + Math.sin(t * .7 + i) * .01; g.save(); g.translate(x * w, y * h); g.rotate(t * (rnd(i, 2) - .5) * 2 + i); g.fillRect(-s, -s * .5, s * 2, s); g.restore() } }

/** Nearly nothing: one far light, and the shape of somebody very small under it. */
export const hush: Painting = (g, w, h, t) => {
  fill(g, w, h, '#000', '#030209', '#000'); const x = w * .5, y = h * .34, k = .75 + .25 * Math.sin(t * 1.3); ash(g, w, h, t, 26, '#6f63b833')
  glow(g, x, y, w * .34, '#2a2470', .7 * k); g.save(); g.translate(x, y); g.fillStyle = '#dff6ff'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-w * .0035, 0); g.lineTo(0, -w * (i % 2 ? .10 : .055) * k); g.lineTo(w * .0035, 0); g.fill() } g.restore(); glow(g, x, y, w * .05, '#bff0ff', k)
}
/** The day the sky dropped: it comes down like a lid, and the tallest roofs go first. */
export const drop: Painting = (g, w, h, t) => {
  fill(g, w, h, '#1a0a4a', '#5a2fd0', '#ffb48a', '#fff0d8'); const push = .012 * Math.sin(t * .9), lid = (x: number) => h * (.40 + push + .20 * (x - .55) ** 2 + .016 * wave(x * 5, 2)); g.save(); g.translate(w / 2, h / 2); g.rotate(-.075); g.scale(1.14, 1.14); g.translate(-w / 2, -h / 2)
  skyline(g, w, h * .90, w * .16, '#9a5fd8', 3); skyline(g, w, h * .95, w * .22, '#4a2399', 7, '', '#ffb48a')
  const B = [[-.04, .20, .30], [.18, .17, .16], [.37, .23, .04], [.62, .15, .22], [.79, .25, .10]] as const; for (const [x, a, y] of B) { g.fillStyle = '#120733'; g.fillRect(w * x, h * (.30 + y), w * a, h); g.fillStyle = '#ff9a6a'; g.fillRect(w * (x + a) - w * .010, h * (.30 + y), w * .010, h); for (let r = 0; r < 16; r++) for (let c = 0; c < 4; c++) if (rnd(r * 5 + c + x * 90, 6) > .62) { g.fillStyle = rnd(r + c, 8) > .5 ? '#ffd27a' : '#6a3fd0'; g.fillRect(w * (x + a * (.12 + c * .21)), h * (.36 + y + r * .042), w * a * .12, h * .020) } }
  for (const [k, c] of [[.030, '#fff'], [.018, '#d9c2ff'], [0, '#3b1690'], [-.05, '#260d68'], [-.11, '#150642'], [-.18, '#0a0326']] as const) torn(g, w, h, x => lid(x) + h * (k + (k < 0 ? .030 * Math.abs(wave(x * 9, k * 60 + t * .1)) : 0)), c); torn(g, w, h, () => -h * .1, '#0a0326')
  for (let i = 0; i < 46; i++) { const x = .28 + .75 * rnd(i, 3), q = (rnd(i, 5) + t * (.10 + .2 * rnd(i, 7))) % 1, s = w * (.006 + .026 * rnd(i, 9) ** 2); g.save(); g.translate(w * x, lid(x) + h * .52 * q * q); g.rotate(i + t * (rnd(i, 13) - .5) * 3); g.fillStyle = i % 4 ? '#120733' : '#ff9a6a'; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28, u = s * (.6 + .6 * rnd(i * 6 + k, 11)); g.lineTo(Math.cos(a) * u, Math.sin(a) * u) } g.fill(); g.restore() } g.restore()
  for (let i = 0; i < 40; i++) { const x = w * rnd(i, 21), y = h * (((rnd(i, 23) + t * (.6 + .5 * rnd(i, 25))) % 1.2) - .2), l = h * (.08 + .22 * rnd(i, 27)), a = w * (.001 + .004 * rnd(i, 29)); g.fillStyle = i % 3 ? '#ffffffb0' : '#0a0326'; g.beginPath(); g.moveTo(x - a, y); g.lineTo(x + a, y); g.lineTo(x + l * .02, y + l); g.fill() }
}
/** A number above the clouds, seen from the bottom of a street. */
export const zero = (n: number): Painting => (g, w, h, t) => {
  fill(g, w, h, '#0b0830', '#2a1b86', '#6d4be0'); const x = w * .5, y = h * .36, k = .85 + .15 * Math.sin(t * 1.1); glow(g, x, y, w * .75, '#4a3ad8', .8 * k)
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${w * .78}px 'Barlow Condensed', sans-serif`; for (const [s, c, a] of [[1.0, '#8fe9ff', .25], [.55, '#c9f6ff', .5]] as const) { g.globalAlpha = a * k; g.lineWidth = w * .05 * s; g.strokeStyle = c; g.strokeText(String(n), x, y) } g.globalAlpha = 1; g.fillStyle = '#fbffff'; g.fillText(String(n), x, y); g.restore()
  for (const [q, c, a] of [[.42, '#4a2fc4', .92], [.52, '#2c1a8a', .95], [.62, '#170d52', 1]] as const) { g.globalAlpha = a; torn(g, w, h, u => h * (q + .05 * wave(u * 3 + t * .04 * q, q * 20) + .035 * Math.abs(wave(u * 9 - t * .03, q * 9))), c, false) } g.globalAlpha = 1
  for (const s of [1, -1]) { g.fillStyle = '#04030e'; g.beginPath(); const X = (a: number) => (s > 0 ? a : 1 - a) * w; g.moveTo(X(0), 0); g.lineTo(X(.10), h * .16); g.lineTo(X(.13), h * .15); g.lineTo(X(.155), h * .34); g.lineTo(X(.20), h * .33); g.lineTo(X(.30), h); g.lineTo(X(0), h); g.fill(); g.strokeStyle = '#6fdcff'; g.lineWidth = w * .005; g.beginPath(); g.moveTo(X(.155), h * .34); g.lineTo(X(.20), h * .33); g.lineTo(X(.30), h); g.stroke(); for (let i = 0; i < 12; i++) if (rnd(i, s + 5) > .45) { g.fillStyle = '#ffb34799'; g.fillRect(X(.03 + .055 * (i % 2)) - w * .012, h * (.42 + .045 * i), w * .024, h * .017) } }
  g.strokeStyle = '#04030e'; g.lineWidth = w * .006; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(w * .14, h * (.40 + i * .10)); g.quadraticCurveTo(w * .5, h * (.50 + i * .11), w * .86, h * (.38 + i * .11)); g.stroke() }
}
/** A Well from outside: dusk that stands still over one block. */
export const well: Painting = (g, w, h, t) => {
  fill(g, w, h, '#070a24', '#16245c', '#46539e', '#e9a48c'); for (let i = 0; i < 40; i++) { g.fillStyle = '#ffffff66'; g.fillRect(w * rnd(i, 3), h * .5 * rnd(i, 5), w * .004, w * .004) }
  skyline(g, w, h * .82, w * .15, '#2b3270', 3, '#ffd9a0'); skyline(g, w, h * .90, w * .20, '#171b48', 8, '#ffb347')
  const x = w * .52, y = h * .90, r = w * .43, p = 1 + .008 * Math.sin(t * 1.4); const dome = () => { g.beginPath(); g.ellipse(x, y, r * p, r * 1.36 * p, 0, Math.PI, 0); g.closePath() }; g.save(); dome(); g.save(); g.clip(); fill(g, w, h, '#2c0f7d', '#5a22c9', '#c25bff'); for (let i = 0; i < 5; i++) torn(g, w, h, u => h * (.88 - i * .11 + .03 * wave(u * 5 + t * .1, i * 3)), ['#3a138f', '#4a1cb0', '#5a22c9', '#7a30dd', '#9a45ee'][i]!, true)
  g.fillStyle = '#0a0424'; const bw = w * .24, bh = h * .52; g.fillRect(x - bw / 2, y - bh, bw, bh); g.fillRect(x - bw * .32, y - bh - h * .035, bw * .34, h * .04); g.fillRect(x + bw * .22, y - bh - h * .07, w * .006, h * .07); for (let k = 0; k < 9; k++) for (let c = 0; c < 4; c++) { g.fillStyle = k === 6 && c === 1 ? '#8ff0ff' : rnd(k * 5 + c, 4) > .7 ? '#7a35dd' : '#1c0a52'; g.fillRect(x - bw * .40 + c * bw * .215, y - bh + bh * (.05 + k * .104), bw * .13, bh * .05) }
  g.fillStyle = '#c98bff'; g.fillRect(x + bw / 2 - w * .008, y - bh, w * .008, bh); for (let i = 0; i < 22; i++) { const q = ((rnd(i, 5) - t * (.03 + .05 * rnd(i, 7))) % 1 + 1) % 1, s = w * (.006 + .016 * rnd(i, 11)); g.save(); g.translate(x + (rnd(i, 9) - .5) * r * 1.6, y - r * 1.2 * (1 - q)); g.rotate(i + t * .4); g.fillStyle = i % 3 ? '#1a0a4a' : '#d9a8ff'; g.fillRect(-s, -s * .6, s * 2, s * 1.2); g.restore() } g.restore()
  dome(); g.lineWidth = w * .012; g.strokeStyle = '#e8c9ff'; g.stroke(); g.lineWidth = w * .035; g.globalAlpha = .3; g.strokeStyle = '#b45cff'; g.stroke(); g.restore()
  skyline(g, w, h * .985, w * .17, '#070818', 12, '#ffb347'); g.fillStyle = '#070818'; g.fillRect(0, h * .96, w, h * .04)
}
/** The next Keeper, seen from very far away: legs like cranes over the roofs, and a lamp where a head should be. */
export const far: Painting = (g, w, h, t) => {
  fill(g, w, h, '#05041a', '#141048', '#3a2a92', '#7a4fd0'); const sway = Math.sin(t * .35), x = w * (.60 + .012 * sway), top = h * .20, k = .8 + .2 * Math.sin(t * 1.7); ash(g, w, h, t, 30, '#b9a6ff44')
  glow(g, x, top, w * .5, '#ffcf8a', .35 * k); skyline(g, w, h * .80, w * .13, '#231a66', 3); g.strokeStyle = g.fillStyle = '#0b0730'; g.lineCap = 'round'; g.lineJoin = 'round'
  for (const [a, b, q] of [[-.17, .30, .9], [-.06, .34, 1], [.08, .33, 1], [.20, .29, .9]] as const) { g.lineWidth = w * .022 * q; g.beginPath(); g.moveTo(x, top + h * .10); g.lineTo(x + w * a * 1.5, top + h * b * .62); g.lineTo(x + w * (a + .02 * sway * q), h * .95); g.stroke() }
  g.beginPath(); g.ellipse(x, top + h * .07, w * .055, h * .055, .1 * sway, 0, 7); g.fill(); g.lineWidth = w * .02; g.beginPath(); g.moveTo(x, top + h * .04); g.lineTo(x, top); g.stroke(); g.fillStyle = '#fff3d6'; g.beginPath(); g.arc(x, top, w * .030, 0, 7); g.fill(); glow(g, x, top, w * .12, '#ffe2a8', k)
  for (const [q, c, a] of [[.62, '#4a34b0', .55], [.72, '#2a1c78', .7]] as const) { g.globalAlpha = a; torn(g, w, h, u => h * (q + .03 * wave(u * 3 + t * .03, q * 20)), c, false) } g.globalAlpha = 1; skyline(g, w, h * .93, w * .19, '#0d0a34', 8, '#ffb347'); skyline(g, w, h * 1.02, w * .22, '#05041a', 12, '#ffb347')
}
/** The old wall behind the ring: ten people with their arms up. Everybody takes it for a dance. */
export const mural: Painting = (g, w, h) => {
  g.fillStyle = '#2f5a66'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#2a5260' : '#366471'; const s = w * (.03 + .08 * rnd(i, 3)); g.beginPath(); g.ellipse(w * rnd(i, 5), h * rnd(i, 7), s, s * .3, rnd(i, 9) * 3, 0, 7); g.fill() }
  const arc = (x: number) => h * (.20 + .34 * (x - .5) ** 2); g.fillStyle = '#e9c46a'; g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 40; i++) g.lineTo(w * i / 40, arc(i / 40)); g.lineTo(w, 0); g.fill(); g.fillStyle = '#d9a441'; for (let i = 0; i < 24; i++) { const x = rnd(i, 13); g.beginPath(); g.arc(w * x, arc(x) * rnd(i, 15) * .8, w * .006, 0, 7); g.fill() }
  for (let i = 0; i < 10; i++) { const x = w * (.065 + .0966 * i), top = arc(x / w), s = w * .032, hip = h * .66, c = ['#f4e3c1', '#d96c4f', '#f4e3c1', '#e9c46a'][i % 4]!; g.strokeStyle = g.fillStyle = c; g.lineCap = 'round'; g.lineWidth = s * .55; const shoulder = h * .47; g.beginPath(); g.moveTo(x - s * .9, top + s * .3); g.quadraticCurveTo(x - s * 1.1, shoulder - s, x, shoulder); g.quadraticCurveTo(x + s * 1.1, shoulder - s, x + s * .9, top + s * .3); g.stroke(); g.beginPath(); g.arc(x, shoulder - s * 1.0, s * .52, 0, 7); g.fill(); g.lineWidth = s * .95; g.beginPath(); g.moveTo(x, shoulder + s * .2); g.lineTo(x, hip); g.stroke(); g.lineWidth = s * .55; const d = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(x, hip); g.lineTo(x - s * .7 * d, h * .92); g.moveTo(x, hip); g.quadraticCurveTo(x + s * 1.0 * d, h * .78, x + s * .5 * d, h * .92); g.stroke() }
  g.fillStyle = '#1c2a3a'; g.fillRect(0, h * .93, w, h * .07); g.strokeStyle = '#17303a'; g.lineWidth = w * .003; for (let i = 0; i < 7; i++) { let x = w * rnd(i, 21), y = h * rnd(i, 23) * .5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (rnd(i * 9 + k, 25) - .5) * w * .05; y += h * .06; g.lineTo(x, y) } g.stroke() } for (let i = 0; i < 9; i++) { g.fillStyle = '#7f8c95'; const x = w * rnd(i, 27), y = h * (.1 + .8 * rnd(i, 29)), s = w * .018; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, r = s * (.5 + rnd(i * 7 + k, 31)); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * .7) } g.fill() }
}
/** Drags: hands that hold your ankles. Drawn over a picture, coming up from below. */
export const drags: Painting = (g, w, h, t) => {
  for (let i = 0; i < 7; i++) { const x = w * (.02 + .16 * i + .04 * rnd(i, 3)), up = h * (.20 + .16 * rnd(i, 5) + .02 * Math.sin(t * 1.6 + i * 2)), s = w * (.050 + .022 * rnd(i, 7)), lean = (rnd(i, 9) - .5) * .5 + .05 * Math.sin(t + i); g.save(); g.translate(x, h); g.rotate(lean); const hand = () => { g.beginPath(); g.moveTo(-s * .55, 0); g.quadraticCurveTo(-s * .35, -up * .5, -s * .45, -up * .72); for (let f = 0; f < 4; f++) { const a = -.55 + f * .36, l = s * (1.6 + .5 * Math.sin(f * 1.3 + 1)), bx = s * (-.45 + f * .3), by = -up * .74 - s * .3, kx = bx + Math.sin(a) * l * .6, ky = by - Math.cos(a) * l * .6, tx = kx + Math.sin(a + .9 * (f < 2 ? -1 : 1) * .5) * l * .65, ty = ky - Math.cos(a) * l * .35; g.lineTo(bx - s * .11, by); g.lineTo(kx - s * .09, ky); g.lineTo(tx, ty); g.lineTo(kx + s * .10, ky + s * .1); g.lineTo(bx + s * .13, by) } g.lineTo(s * .95, -up * .80); g.lineTo(s * .55, -up * .62); g.quadraticCurveTo(s * .30, -up * .4, s * .55, 0) }
    hand(); g.strokeStyle = '#8f5bff'; g.lineWidth = w * .014; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#05030f'; g.fill(); g.restore() }
  const s = g.createLinearGradient(0, h, 0, h * .8); s.addColorStop(0, '#05030f'); s.addColorStop(1, 'transparent'); g.fillStyle = s; g.fillRect(0, h * .8, w, h * .2)
}

/** By the name the story uses. */
export const PAINTINGS: Record<string, Painting> = { hush, drop, zero: zero(0), one: zero(1), well, far }
