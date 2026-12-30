// Writes the flat one-colour logo files from the same shape as the 3D logo. Run: node scripts/brand/make-flat.mjs
import { writeFileSync } from 'node:fs'
import { ringCentre, RING, RING_HALF, B_HALF, GAP, dropPath, bPath, barPath, chipPath } from '../../src/brand/mark3d.js'

const f = n => +n.toFixed(2), line = (p, close) => 'M' + p.map(q => q.map(f).join(' ')).join('L') + (close ? 'Z' : '')
const drop = line(dropPath, true), W = RING_HALF * 2, S = B_HALF * 2, K = GAP * 2
/** Outline of a bar with slanted ends. */
function bar(p, kA, kB) {
  const n = p.length, d = p.slice(1).map((q, i) => { const l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); return [(q[0] - p[i][0]) / l, (q[1] - p[i][1]) / l] })
  const side = o => p.map((q, i) => {
    const a = d[i - 1], b = d[i], u = v => [v[1], -v[0]]
    if (a && b) { const m = u(a), k = u(b), z = 1 + m[0] * k[0] + m[1] * k[1]; return [q[0] + (m[0] + k[0]) / z * o, q[1] + (m[1] + k[1]) / z * o] }
    const v = a || b, m = u(v), k = a ? kB : kA; return [q[0] + m[0] * o + v[0] * o * k, q[1] + m[1] * o + v[1] * o * k]
  })
  return line([...side(B_HALF), ...side(-B_HALF).reverse()], true)
}
const stroke = (d, w, c = '#000', more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-miterlimit="8" ${more}/>`
const ring = (w, c, more = '') => `<circle cx="${ringCentre[0]}" cy="${ringCentre[1]}" r="${RING}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`
const B = bar(bPath, -.55, .55), M = bar(barPath, 0, 0), C = bar(chipPath, -.71, .55)
const svg = (id, colour) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="788 172 442 442" role="img" aria-label="Blood Calisthenics">
<defs><clipPath id="${id}t"><path d="M700 100H1300V417H700Z"/></clipPath><clipPath id="${id}l"><path d="M700 417H1300V700H700Z"/></clipPath>
<mask id="${id}a" maskUnits="userSpaceOnUse" x="700" y="100" width="600" height="600"><path fill="#fff" d="M700 100H1300V700H700Z"/><g clip-path="url(#${id}t)">${stroke(drop, W + K)}</g></mask>
<mask id="${id}d" maskUnits="userSpaceOnUse" x="700" y="100" width="600" height="600"><path fill="#fff" d="M700 100H1300V700H700Z"/><g clip-path="url(#${id}l)">${ring(W + K, '#000')}</g><path d="${M}" stroke="#000" stroke-width="${K}"/></mask></defs>
<g fill="${colour}"><g mask="url(#${id}a)"><path d="${C}"/>${ring(W, colour)}</g><path d="${B}" /><path d="${M}"/></g><g mask="url(#${id}d)">${stroke(drop, W, colour)}</g></svg>
`
for (const [name, colour] of [['white', '#fff'], ['red', '#ff1e27'], ['black', '#0b0c10']]) writeFileSync(new URL(`../../src/brand/mark-${name}.svg`, import.meta.url), svg(name[0], colour))
