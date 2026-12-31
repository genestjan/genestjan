import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import manifest from '../../content/sounds.json' with { type: 'json' }

// ---------------------------------------------------------------- a pretend page and audio context
class Param {
  value = 1; ramps: number[] = []
  setValueAtTime(v: number) { this.value = v }
  linearRampToValueAtTime(v: number) { this.value = v; this.ramps.push(v) }
  exponentialRampToValueAtTime(v: number) { this.value = v }
  cancelScheduledValues() {}
}
class Node {
  to: Node | null = null; gain = new Param(); frequency = new Param(); playbackRate = new Param()
  buffer: { file: string } | null = null; loop = false; loopStart = 0; loopEnd = 0
  started: [number, number] | null = null; stopped = false; onended: (() => void) | null = null
  connect(n: Node) { this.to = n; return n }
  start(at = 0, offset = 0) { this.started = [at, offset] }
  stop() { this.stopped = true }
}
let sources: Node[] = [], gains: Node[] = [], fetched: string[] = [], decoded: string[] = [], broken = new Set<string>()
let held: (() => void)[] | null = null
class Context {
  static made: Context
  state = 'running'; currentTime = 0; destination = new Node()
  constructor() { Context.made = this }
  resume() { return Promise.resolve() }
  createGain() { const n = new Node(); gains.push(n); return n }
  createBufferSource() { const n = new Node(); sources.push(n); return n }
  createOscillator() { return new Node() }
  decodeAudioData(bytes: ArrayBuffer) { const file = new TextDecoder().decode(bytes); decoded.push(file); return Promise.resolve({ file }) }
}
const watchers: (() => void)[] = []
const page = { visibilityState: 'visible', addEventListener: (_: string, f: () => void) => { watchers.push(f) } }
Object.assign(globalThis, {
  document: page, AudioContext: Context,
  fetch: async (url: string) => {
    const file = url.replace(/^\/(media\/sound\/)?/, '')
    fetched.push(file)
    if (held) await new Promise<void>(go => held!.push(go))
    if (broken.has(file)) throw new Error('offline')
    return { ok: !file.startsWith('gift'), arrayBuffer: async () => new TextEncoder().encode(file).buffer }
  },
})
const { unlockSound, cue } = await import('./index.ts')

type Sound = typeof import('./sound.ts')
const all: Sound[] = []
/** A fresh copy of the module, with the others turned off. */
async function fresh(music = 100, effects = 100): Promise<Sound> {
  all.forEach(s => { s.music(null, { fade: 0 }); s.volumes({ music: 0, effects: 0 }) })
  show(true)
  const s: Sound = await import(`./sound.ts?${all.length}`)
  all.push(s); sources = []; gains = []; fetched = []; decoded = []; broken = new Set(); held = null
  s.volumes({ music, effects })
  return s
}
const settle = () => new Promise(ok => setTimeout(ok, 5))
function show(on: boolean) { page.visibilityState = on ? 'visible' : 'hidden'; watchers.forEach(f => f()) }
const release = async () => { const waiting = held!; held = null; waiting.forEach(go => go()); await settle() }
const live = () => sources.filter(s => s.started && !s.stopped)
const files = () => live().map(s => s.buffer!.file)
/** The node that dips is the only one ever ramped down to a half. */
const dips = () => gains.filter(g => g.gain.ramps.includes(.5))

// ---------------------------------------------------------------- tests
test('before the first tap nothing is fetched, and the music asked for starts with the tap', async () => {
  const s = await fresh()
  s.music('home'); s.sfx('tap'); await settle()
  assert.deepEqual(fetched, [])
  unlockSound(); await settle()
  assert.deepEqual(files(), ['home.mp3'])
  const [home] = live()
  assert.deepEqual([home!.loop, home!.loopStart, home!.loopEnd, home!.started![1]], [true, .5, 24.5, .5])
})

test('layers start in the same instant; asking again only changes what is heard', async () => {
  const s = await fresh()
  s.music('slab'); await settle()
  assert.deepEqual(files(), ['slab-1.mp3', 'slab-2.mp3', 'slab-3.mp3'])
  assert.equal(new Set(live().map(x => String(x.started))).size, 1)
  const heard = () => live().map(x => x.to!.gain.value)
  assert.deepEqual(heard(), [1, 0, 0])
  s.music('slab', { layers: 3 }); assert.deepEqual(heard(), [1, 1, 1])
  s.music('slab'); assert.deepEqual(heard(), [1, 1, 1])
  assert.equal(sources.length, 3); assert.equal(fetched.length, 3)
})

test('a new track replaces the old one, and only the last two tracks are kept', async () => {
  const s = await fresh()
  s.music('home'); await settle()
  s.music('prologue'); await settle()
  assert.deepEqual(files(), ['prologue.mp3'])
  s.music('home'); await settle()
  assert.deepEqual(fetched, ['home.mp3', 'prologue.mp3'])
  s.music('slab'); await settle()
  s.music('prologue'); await settle()
  assert.equal(fetched.filter(f => f === 'prologue.mp3').length, 2)
  s.music(null); assert.deepEqual(files(), [])
})

test('what changes while a track loads wins', async () => {
  for (const change of [(s: Sound) => s.music(null), (s: Sound) => s.volumes({ music: 0, effects: 100 }), () => show(false)]) {
    const s = await fresh()
    held = []; s.music('home'); await settle(); change(s); await release()
    assert.deepEqual(files(), [])
  }
  const s = await fresh()
  held = []; s.music('home'); s.music('prologue'); await settle(); await release()
  assert.deepEqual(files(), ['prologue.mp3'])
})

test('volume 0 means nothing is fetched, decoded or played', async () => {
  const s = await fresh(0, 0)
  s.music('slab', { layers: 3 }); s.sfx('heavy'); await settle()
  assert.deepEqual([fetched, decoded, sources.length], [[], [], 0])
  s.volumes({ music: 50, effects: 0 }); await settle()
  assert.equal(live().length, 3)
  s.volumes({ music: 0, effects: 0 }); assert.equal(live().length, 0)
  const t = await fresh(0, 100)
  held = []; t.sfx('jab'); await settle(); t.volumes({ music: 0, effects: 0 }); await release()
  assert.deepEqual([decoded, sources.length], [[], 0])
})

test('a variation is never played twice running, and each file is fetched once', async () => {
  const s = await fresh(), played: string[] = []
  for (let i = 0; i < 60; i++) { s.sfx('jab', { rate: 1.1, gain: .5 }); await settle(); played.push(sources.at(-1)!.buffer!.file); sources.at(-1)!.onended!() }
  assert.ok(played.every((f, i) => f !== played[i - 1]))
  assert.deepEqual([...new Set(played)].sort(), ['jab-1.mp3', 'jab-2.mp3', 'jab-3.mp3'])
  assert.equal(fetched.length, 3)
  assert.deepEqual([sources[0]!.playbackRate.value, sources[0]!.to!.gain.value], [1.1, .5])
})

test('at most 8 sounds at once, the oldest making way', async () => {
  const s = await fresh()
  for (let i = 0; i < 12; i++) { s.sfx('hit'); await settle() }
  assert.equal(live().length, 8)
  assert.ok(sources.slice(0, 4).every(x => x.stopped))
  const t = await fresh()
  held = []; for (let i = 0; i < 12; i++) t.sfx('crack'); await settle(); await release()
  assert.equal(live().length, 8)
})

test('a late fight sound is dropped, a late story moment still plays', async t => {
  const s = await fresh()
  let now = 0
  t.mock.method(Date, 'now', () => now)
  held = []; s.sfx('jab'); s.sfx('heavy'); for (const id of ['lift', 'gift', 'fall', 'one'] as const) s.sfx(id); await settle()
  now = 5000; broken = new Set(); await release()
  assert.deepEqual(files().map(f => f.replace('.mp3', '')).sort(), ['fall', 'lift', 'one'])
})

test('the music dips under the big sounds and the workout cues, and under nothing else', async () => {
  const s = await fresh()
  s.music('home'); s.sfx('tap'); await settle()
  assert.equal(dips().length, 0)
  for (const id of ['heavy', 'fall', 'lift', 'one'] as const) {
    s.sfx(id); await settle()
    assert.equal(dips().length, 1, id); assert.equal(dips()[0]!.gain.value, 1)
    dips()[0]!.gain.ramps = []
  }
  cue('Go'); assert.equal(dips().length, 1)
})

test('silent while the page is hidden, back when it is seen again', async () => {
  const s = await fresh()
  s.music('slab', { layers: 2 }); await settle()
  show(false)
  assert.equal(live().length, 0)
  s.sfx('tap'); await settle(); assert.equal(live().length, 0)
  show(true); await settle()
  assert.deepEqual(files(), ['slab-1.mp3', 'slab-2.mp3', 'slab-3.mp3'])
  assert.deepEqual(live().map(x => x.to!.gain.value), [1, 1, 0])
  assert.equal(fetched.length, 3)
})

test('a missing or failed file is quiet, and is tried again next time', async () => {
  const s = await fresh()
  broken = new Set(['slab-2.mp3', 'tap.mp3'])
  s.music('slab', { layers: 3 }); s.sfx('tap'); s.sfx('gift'); await settle()
  assert.deepEqual(files(), ['slab-1.mp3', 'slab-3.mp3'])
  broken = new Set(); s.sfx('tap'); await settle()
  assert.ok(files().includes('tap.mp3'))
  s.music(null); s.music('slab'); await settle()
  assert.equal(fetched.filter(f => f === 'slab-2.mp3').length, 2)
})

test('numbers that make no sense do not throw', async () => {
  const s = await fresh(NaN, 1000)
  s.music('home', { layers: -4, fade: NaN }); s.sfx('tap', { gain: Infinity, rate: -1 }); await settle()
  assert.deepEqual(files(), ['tap.mp3'])
  assert.equal(sources.at(-1)!.playbackRate.value, .25)
})

test('every file named in sounds.json is there, and the loops are inside their files', () => {
  for (const [id, entry] of Object.entries(manifest)) for (const file of entry.files) assert.ok(existsSync(new URL(`../../public/${file}`, import.meta.url)), `${id}: ${file}`)
  for (const id of ['home', 'prologue', 'slab'] as const) assert.ok(manifest[id].loop.end > manifest[id].loop.start)
})
