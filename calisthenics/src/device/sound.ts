/**
 * Music and effects. Nothing plays before the first tap (`unlockSound`), while the page is hidden, or at volume 0.
 * Both volumes start at 0, so the app has to call `volumes` with the user's settings. No call here throws.
 */
import manifest from '../../content/sounds.json' with { type: 'json' }
import { audioContext, onSound } from './index.ts'

export type MusicId = 'home' | 'prologue' | 'slab'
export type SfxId = 'lift' | 'gift' | 'jab' | 'hit' | 'heavy' | 'sweep' | 'duck' | 'crack' | 'fall' | 'one' | 'page' | 'tap' | 'ready'
interface Entry { files: string[]; gain: number; loop?: { start: number; end: number }; layers?: number }
const SOUNDS: Record<MusicId | SfxId, Entry> = manifest

const BASE = import.meta.env ? import.meta.env.BASE_URL : '/'
const DUCKERS = new Set<SfxId>(['heavy', 'fall', 'lift', 'one'])
/** The story's own moments, often heard only once: they play however long they took to load. */
const MOMENTS = new Set<SfxId>(['lift', 'gift', 'fall', 'one'])
const DIP = .5 /* about 6 dB */, DIP_S = .4, VOICES = 8, TOO_LATE_MS = 1000

interface Graph { ctx: AudioContext; shown: GainNode; music: GainNode; dip: GainNode; effects: GainNode }
interface Track { id: MusicId; fade: GainNode; layers: (GainNode | null)[]; sources: AudioBufferSourceNode[] }
interface Voice { source: AudioBufferSourceNode | null }

let graph: Graph | null = null, playing: Track | null = null
let want: { id: MusicId | null; layers: number; fade: number } = { id: null, layers: 1, fade: 1 }
const level = { music: 0, effects: 0 }
const voices: Voice[] = []
const last = new Map<SfxId, number>()
const effectFiles = new Map<string, Promise<AudioBuffer | null>>()
/** The two tracks asked for most recently, the older first. */
const tracks = new Map<MusicId, Promise<(AudioBuffer | null)[]>>()

const hidden = () => document.visibilityState === 'hidden'
const loudness = (v: number) => (v / 100) ** 2
const within = (v: number | undefined, low: number, high: number, other: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : other

/** The nodes, or null when nothing may be heard now. */
function open(): Graph | null {
  const ctx = audioContext()
  if (!ctx || ctx.state !== 'running' || hidden()) return null
  if (!graph) {
    const shown = ctx.createGain(), music = ctx.createGain(), dip = ctx.createGain(), effects = ctx.createGain()
    shown.connect(ctx.destination); music.connect(shown); dip.connect(music); effects.connect(shown)
    music.gain.value = loudness(level.music); effects.gain.value = loudness(level.effects)
    graph = { ctx, shown, music, dip, effects }
  }
  return graph
}
function ramp(ctx: AudioContext, param: AudioParam, to: number, seconds: number) {
  const t = ctx.currentTime, from = param.value
  param.cancelScheduledValues(t); param.setValueAtTime(from, t)
  if (seconds > 0) param.linearRampToValueAtTime(to, t + seconds); else param.setValueAtTime(to, t)
}
function dip() {
  const g = open()
  if (!g) return
  const t = g.ctx.currentTime, p = g.dip.gain, from = p.value
  // A second call while the music is down starts the 0.4 s again. It never dips twice as far.
  p.cancelScheduledValues(t); p.setValueAtTime(from, t); p.linearRampToValueAtTime(DIP, t + .03)
  p.setValueAtTime(DIP, t + DIP_S); p.linearRampToValueAtTime(1, t + DIP_S + .2)
}
async function load(ctx: AudioContext, file: string, stillWanted: () => boolean): Promise<AudioBuffer | null> {
  try {
    const reply = await fetch(BASE + file)
    if (!reply.ok) return null
    const bytes = await reply.arrayBuffer()
    return stillWanted() ? await ctx.decodeAudioData(bytes) : null
  } catch { return null }
}

// ---------------------------------------------------------------- music
const target = () => level.music > 0 ? want.id : null

function stop(track: Track, seconds: number) {
  if (!graph) return
  try {
    ramp(graph.ctx, track.fade.gain, 0, seconds)
    for (const s of track.sources) s.stop(graph.ctx.currentTime + seconds)
  } catch { /* already stopped */ }
}
function setLayers(seconds: number) {
  if (!graph || !playing) return
  const gain = SOUNDS[playing.id].gain
  for (const [i, node] of playing.layers.entries()) if (node) ramp(graph.ctx, node.gain, i < want.layers ? gain : 0, seconds)
}
function start(g: Graph, id: MusicId, buffers: (AudioBuffer | null)[]) {
  const { loop, gain } = SOUNDS[id], fade = g.ctx.createGain(), at = g.ctx.currentTime + .05
  fade.gain.value = 0
  fade.gain.setValueAtTime(0, at)
  if (want.fade > 0) fade.gain.linearRampToValueAtTime(1, at + want.fade); else fade.gain.setValueAtTime(1, at)
  fade.connect(g.dip)
  const track: Track = { id, fade, layers: [], sources: [] }
  // Every layer starts now, the silent ones too, so that they stay locked together.
  for (const [i, buffer] of buffers.entries()) {
    if (!buffer) { track.layers.push(null); continue }
    const node = g.ctx.createGain(), source = g.ctx.createBufferSource()
    node.gain.value = i < want.layers ? gain : 0
    source.buffer = buffer; source.loop = true
    if (loop) { source.loopStart = loop.start; source.loopEnd = loop.end }
    source.connect(node).connect(fade)
    source.start(at, loop?.start ?? 0)
    track.layers.push(node); track.sources.push(source)
  }
  playing = track
}
function tracksFor(ctx: AudioContext, id: MusicId) {
  const files = tracks.get(id) ?? Promise.all(SOUNDS[id].files.map(f => load(ctx, f, () => level.music > 0))).then(buffers => {
    // A file that failed is asked for again next time.
    if (buffers.includes(null) && tracks.get(id) === files) tracks.delete(id)
    return buffers
  })
  tracks.delete(id); tracks.set(id, files)
  for (const old of tracks.keys()) { if (tracks.size <= 2) break; tracks.delete(old) }
  return files
}
/** Makes what is heard match what was last asked for. Safe to call at any time. */
function sync() {
  const g = open()
  if (!g) return
  const id = target()
  if (playing && playing.id === id) return setLayers(want.fade)
  if (!id) { if (playing) stop(playing, level.music > 0 ? want.fade : 0); playing = null; return }
  // The old track plays on until the new one is ready.
  void tracksFor(g.ctx, id).then(buffers => {
    const now = open()
    if (!now || target() !== id || playing?.id === id) return
    if (playing) stop(playing, want.fade)
    playing = null
    if (buffers.some(Boolean)) start(now, id, buffers)
  }).catch(e => console.warn('Music is not available', e))
}

/**
 * Cross-fades to a track, or to silence with null. `layers` is how many of the track's stems are heard (the Slab has 3);
 * a new track starts with 1 and asking for the same track again only changes them. `fade` is in seconds.
 */
export function music(id: MusicId | null, opts: { layers?: number; fade?: number } = {}): void {
  want = { id, layers: within(opts.layers, 0, 3, id === want.id ? want.layers : 1), fade: within(opts.fade, 0, 30, 1) }
  sync()
}

// ---------------------------------------------------------------- effects
function forget(voice: Voice) { const i = voices.indexOf(voice); if (i >= 0) voices.splice(i, 1) }
function silence(voice: Voice) { forget(voice); try { voice.source?.stop() } catch { /* already stopped */ } }

/** Plays a short sound once. `gain` is 0 to 2 (1 as mixed); `rate` is 0.25 to 4 and changes speed and pitch. */
export function sfx(id: SfxId, opts: { gain?: number; rate?: number } = {}): void {
  const g = level.effects > 0 ? open() : null, entry = SOUNDS[id]
  if (!g || !entry) return
  const count = entry.files.length, before = last.get(id)
  let n = Math.floor(Math.random() * (before === undefined ? count : count - 1))
  if (before !== undefined && count > 1 && n >= before) n++
  n = Math.max(0, n); last.set(id, n)
  const file = entry.files[n]!, voice: Voice = { source: null }, asked = Date.now()
  voices.push(voice)
  if (voices.length > VOICES) silence(voices[0]!)
  const buffer = effectFiles.get(file) ?? load(g.ctx, file, () => level.effects > 0).then(b => { if (!b) effectFiles.delete(file); return b })
  effectFiles.set(file, buffer)
  void buffer.then(b => {
    const now = open()
    // Dropped while it loaded, or a fight sound so late that it would no longer belong to what happened.
    if (!b || !now || !voices.includes(voice) || level.effects <= 0 || (!MOMENTS.has(id) && Date.now() - asked > TOO_LATE_MS)) return forget(voice)
    const source = now.ctx.createBufferSource(), node = now.ctx.createGain()
    source.buffer = b; source.playbackRate.value = within(opts.rate, .25, 4, 1)
    node.gain.value = entry.gain * within(opts.gain, 0, 2, 1)
    source.connect(node).connect(now.effects)
    source.onended = () => forget(voice)
    voice.source = source
    source.start()
    if (DUCKERS.has(id)) dip()
  }).catch(e => { forget(voice); console.warn('A sound is not available', e) })
}

// ---------------------------------------------------------------- settings and the page
/** Both 0 to 100, as in the settings. At 0 nothing of that kind is fetched, decoded or played. */
export function volumes(next: { music: number; effects: number }): void {
  level.music = within(next.music, 0, 100, 0); level.effects = within(next.effects, 0, 100, 0)
  if (graph) {
    ramp(graph.ctx, graph.music.gain, loudness(level.music), .05)
    ramp(graph.ctx, graph.effects.gain, loudness(level.effects), .05)
  }
  if (level.effects <= 0) [...voices].forEach(silence)
  if (level.music <= 0 && playing) { stop(playing, 0); playing = null }
  sync()
}

onSound(what => { if (what === 'cue') dip(); else sync() })
// The shared context is left running, so the workout beeps behave as before. Only our own sounds stop.
document.addEventListener('visibilitychange', () => {
  if (hidden()) {
    if (graph) ramp(graph.ctx, graph.shown.gain, 0, 0)
    ;[...voices].forEach(silence)
    if (playing) { stop(playing, 0); playing = null }
    return
  }
  if (graph) ramp(graph.ctx, graph.shown.gain, 1, 0)
  // Some phones pause the context while the page is away.
  const ctx = audioContext()
  if (ctx && ctx.state !== 'running') void ctx.resume().then(sync).catch(() => {})
  else sync()
})
