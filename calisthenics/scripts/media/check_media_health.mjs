// Checks every row of content/media.json.
//   node scripts/media/check_media_health.mjs [--videos] [--files] [--json out.json]
// With neither --videos nor --files it does both. --videos asks YouTube's oEmbed address about each embed; it never
// loads a video. Exit 1: something is broken. Exit 2: nothing known to be broken, but something could not be checked.
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'

const root = new URL('../../', import.meta.url), media = JSON.parse(readFileSync(new URL('content/media.json', root), 'utf8'))
const args = process.argv.slice(2), out = args.includes('--json') ? args[args.indexOf('--json') + 1] : null
if (args.includes('--json') && !out) { console.error('--json needs a file name'); process.exit(1) }
const videos = args.includes('--videos') || !args.includes('--files'), files = args.includes('--files') || !args.includes('--videos')
const PARALLEL = 4, TRIES = 3, LIMIT = 60_000, TOTAL_LIMIT = 6_000_000
const wait = ms => new Promise(ok => setTimeout(ok, ms))

/** ok | gone | refused | unchecked */
async function embed(id) {
  const address = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`
  let why = ''
  for (let i = 0; i < TRIES; i++) {
    if (i) await wait(1000 * 2 ** i)
    try {
      // curl follows the proxy settings of the machine; Node's fetch does not always.
      const { stdout } = await promisify(execFile)('curl', ['-sS', '-m', '20', '-w', '\n%{http_code}', address])
      const cut = stdout.lastIndexOf('\n'), status = Number(stdout.slice(cut + 1))
      if (status === 200) { const j = JSON.parse(stdout.slice(0, cut)); return { state: 'ok', title: j.title, author: j.author_name } }
      if (status === 404) return { state: 'gone', why: 'HTTP 404' }
      if (status === 401 || status === 403) return { state: 'refused', why: `HTTP ${status}` }
      why = `HTTP ${status}`
      if (status !== 429 && status < 500) break
    } catch (e) { why = String(e.stderr || e.message).trim().split('\n')[0] }
  }
  return { state: 'unchecked', why }
}

const probe = (() => { try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); return true } catch { return false } })()
function local(m) {
  const problems = []
  for (const path of [m.source, m.poster].filter(Boolean)) {
    const file = new URL(`public/${path}`, root)
    if (!existsSync(file)) { problems.push(`${path} is missing`); continue }
    const size = statSync(file).size
    if (!size) problems.push(`${path} is empty`)
    if (path.endsWith('.svg')) {
      const text = readFileSync(file, 'utf8')
      if (size > LIMIT) problems.push(`${path} is ${size} bytes, over ${LIMIT}`)
      if (!text.startsWith('<svg') || /<script|<!DOCTYPE|<!ENTITY|<foreignObject|<image|<style|\son\w+\s*=|href\s*=|url\(/i.test(text)) problems.push(`${path} is not a plain drawing`)
    } else if (probe) {
      try { execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file.pathname, '-f', 'null', '-'], { stdio: 'pipe' }) } catch { problems.push(`${path} does not decode`) }
    }
  }
  if (m.licence.startsWith('CC BY-SA') && !m.source.startsWith('media/by-sa/')) problems.push('share-alike art must be in media/by-sa/')
  if (!m.changes) problems.push('changes are not recorded')
  return problems
}

const rows = [], notes = []
for (const m of media) {
  const problems = ['title', 'author', 'authorUrl', 'licence', 'licenceUrl', 'attribution', 'checkedOn'].filter(k => !m[k]).map(k => `${k} is empty`)
  for (const k of ['authorUrl', 'licenceUrl']) if (m[k] && !m[k].startsWith('https://')) problems.push(`${k} is not https`)
  rows.push({ id: m.id, type: m.type, source: m.source, state: 'ok', problems, m })
}
if (files) {
  for (const r of rows) if (r.type !== 'embed-iframe') r.problems.push(...local(r.m))
  const paths = [...new Set(media.filter(m => m.type !== 'embed-iframe').flatMap(m => [m.source, m.poster].filter(Boolean)))]
  const total = paths.reduce((n, p) => n + (existsSync(new URL(`public/${p}`, root)) ? statSync(new URL(`public/${p}`, root)).size : 0), 0)
  notes.push(`local files: ${paths.length}, ${total} bytes`)
  if (total > TOTAL_LIMIT) rows.push({ id: 'public/media', type: 'all', source: '', state: 'ok', problems: [`${total} bytes is over ${TOTAL_LIMIT}`] })
  if (media.some(m => m.licence.startsWith('CC BY-SA')) && !existsSync(new URL('public/media/by-sa/LICENCE.txt', root))) rows.push({ id: 'public/media/by-sa', type: 'all', source: '', state: 'ok', problems: ['LICENCE.txt is missing'] })
  if (!probe) notes.push('ffprobe is not installed, so clips were not decoded')
}
if (videos) {
  const queue = rows.filter(r => r.type === 'embed-iframe'), answers = new Map()
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let r; (r = queue.shift());) {
      // The same video can serve two exercises: ask once.
      if (!answers.has(r.source)) answers.set(r.source, embed(r.source))
      const a = await answers.get(r.source)
      r.state = a.state
      if (a.state === 'gone') r.problems.push(`video is gone (${a.why})`)
      if (a.state === 'refused') r.problems.push(`embedding is refused (${a.why})`)
      if (a.state === 'unchecked') r.why = a.why
      if (a.state === 'ok' && a.title.replace(/[\u2013\u2014]/g, '-') !== r.m.title) notes.push(`${r.id}: YouTube now calls it "${a.title}"`)
    }
  }))
}
for (const r of rows) { delete r.m; if (r.problems.length) r.state = r.state === 'ok' ? 'broken' : r.state }

const broken = rows.filter(r => r.problems.length), unchecked = rows.filter(r => r.state === 'unchecked')
const checked = rows.filter(r => (r.type === 'embed-iframe' ? videos : files))
const pad = (s, n) => String(s).padEnd(n)
for (const r of [...checked, ...rows.filter(r => r.type === 'all')]) console.log(`${pad(r.id, 36)} ${pad(r.type, 13)} ${pad(r.state, 10)} ${r.problems.join('; ') || r.why || ''}`)
for (const n of notes) console.log(`note: ${n}`)
console.log(`\n${checked.length} checked, ${broken.length} broken, ${unchecked.length} could not be checked`)
if (out) writeFileSync(out, JSON.stringify({ checkedAt: new Date().toISOString(), videos, files, notes, rows }, null, 2) + '\n')
process.exitCode = broken.length ? 1 : unchecked.length ? 2 : 0
