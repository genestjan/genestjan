// Content integrity: ids, links, media files, placeholder text. Exits 1 with a list of problems.
import { createEngine } from '../../src/engine/client.ts'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
const root = new URL('../../', import.meta.url), read = p => JSON.parse(readFileSync(new URL(p, root), 'utf8'))
const nodes = read('content/progressions.json').exercises, media = read('content/media.json'), programs = read('content/programs.json')
const full = readdirSync(new URL('content/exercises/', root)).filter(f => f.endsWith('.json')).flatMap(f => read(`content/exercises/${f}`))
const bad = [], say = (where, what) => bad.push(`${where}: ${what}`), ids = new Set(nodes.map(n => n.id)), clips = new Map(media.map(m => [m.id, m]))
if (ids.size !== nodes.length) say('progressions', 'an id is used twice')
if (clips.size !== media.length) say('media', 'an id is used twice')
for (const n of nodes) for (const r of n.requires) if (!ids.has(r)) say(n.id, `needs unknown exercise ${r}`)
for (const e of full) {
  const n = nodes.find(x => x.id === e.id); if (!n) { say(e.id, 'is not in progressions.json'); continue }
  for (const k of ['name', 'category', 'level', 'equipment', 'measure', 'mastery', 'perSide', 'requires']) if (JSON.stringify(n[k]) !== JSON.stringify(e[k])) say(e.id, `${k} differs from progressions.json`)
  for (const k of ['easier', 'harder', 'warmUp']) for (const i of e[k]) if (!ids.has(i)) say(e.id, `${k} has unknown exercise ${i}`)
  // The links must agree with the unlock rule: easier is something this one needs, harder is something that needs this one.
  for (const i of e.easier) if (!e.requires.includes(i)) say(e.id, `easier has ${i}, which it does not require`)
  for (const i of e.harder) if (!nodes.find(x => x.id === i)?.requires.includes(e.id)) say(e.id, `harder has ${i}, which does not require it`)
  for (const list of Object.values(e.muscles)) if (list.includes('Core') && list.includes('Abs')) say(e.id, 'a muscle list has both Core and Abs')
}
for (const m of media) {
  if (!ids.has(m.exerciseId)) say(m.id, `belongs to unknown exercise ${m.exerciseId}`)
  if (media.some(x => x !== m && x.exerciseId === m.exerciseId && (x.type === 'embed-iframe') === (m.type === 'embed-iframe'))) say(m.id, 'there is already a clip of this kind for the exercise')
  if (m.type === 'embed-iframe' ? !/^[\w-]{11}$/.test(m.source) : !existsSync(new URL(`public/${m.source}`, root))) say(m.id, `source ${m.source} is not valid`)
  if (m.poster && !existsSync(new URL(`public/${m.poster}`, root))) say(m.id, 'poster file is missing')
  if ('note' in m && !(typeof m.note === 'string' && m.note.trim())) say(m.id, 'note is empty')
  for (const k of ['title', 'author', 'authorUrl', 'licence', 'licenceUrl', 'attribution', 'checkedOn']) if (!m[k]) say(m.id, `${k} is empty`)
}
for (const p of programs) for (const d of p.days) for (const b of d.blocks) for (const i of b.items) if (!ids.has(i.exerciseId)) say(p.id, `uses unknown exercise ${i.exerciseId}`)
for (const m of JSON.stringify([nodes, media, programs, full]).matchAll(/.{0,30}(\bTODO\b|\bFIXME\b|lorem ipsum|placeholder|example\.com|—|–).{0,30}/gi)) say('text', m[0])
const engine = await createEngine(readFileSync(new URL('public/engine.wasm', root)))
for (const p of engine.call('content.check', { exercises: nodes, programs }).problems) say(p.path, p.message)
if (process.argv.includes('--complete')) for (const n of nodes) if (!full.some(e => e.id === n.id)) say(n.id, 'has no coaching page')
if (process.argv.includes('--complete')) for (const n of nodes) if (!media.some(m => m.exerciseId === n.id && m.type === 'embed-iframe')) say(n.id, 'has no online video')
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log(`content: ${nodes.length} exercises in the tree, ${full.length} with coaching, ${media.length} media, ${programs.length} programs`)
