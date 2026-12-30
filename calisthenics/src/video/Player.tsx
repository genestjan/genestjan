import { useEffect, useRef, useState } from 'preact/hooks'
import type { Checkpoint, Media } from '../contract.ts'
import { Icon } from '../ui/kit.tsx'

export const RATES = [.25, .5, .75, 1]
export const url = (path: string) => `${import.meta.env.BASE_URL}${path}`

/** Loop player for clips we may store: speed, mirror, A to B loop, full screen. */
export function LoopPlayer({ media }: { media: Media }) {
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null)
  const [rate, setRate] = useState(1), [mirror, setMirror] = useState(false), [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false), [at, setAt] = useState(0), [len, setLen] = useState(0)
  const [ab, setAb] = useState<[number | null, number | null]>([null, null])
  // On a first visit the service worker can take over while the clip is loading. The browser will not join the two
  // halves, even on a second try at the same address, so it is loaded once more under a new one before we call it broken.
  // The worker ignores the query, so it is still the same saved file.
  const wanted = useRef(false), again = useRef<number | null>(null)
  const broke = () => {
    const v = video.current; if (!v || again.current != null) return setFailed(true)
    again.current = v.currentTime; v.src = `${url(media.source)}?again`
    if (wanted.current) v.play().catch(() => {})
  }
  useEffect(() => {
    const v = video.current; if (!v) return
    let id = 0
    const watch = () => { if (ab[0] != null && ab[1] != null && (v.currentTime >= ab[1] || v.currentTime < ab[0] - .05)) v.currentTime = ab[0]; setAt(v.currentTime); id = requestAnimationFrame(watch) }
    id = requestAnimationFrame(watch); return () => cancelAnimationFrame(id)
  }, [ab, failed])
  const setSpeed = (r: number) => { setRate(r); if (video.current) video.current.playbackRate = r }
  const nextMark = () => { const t = video.current?.currentTime ?? 0; setAb(([a, b]) => (a == null ? [t, null] : b == null ? (t > a + .15 ? [a, t] : [a, null]) : [null, null])) }
  const jump = (c: Checkpoint) => { setAb([c.startSec, c.endSec]); if (video.current) video.current.currentTime = c.startSec }
  if (failed) return <div class="player"><div class="player-msg" role="alert"><p>This clip did not load. The written steps below still work.</p><button class="btn" onClick={() => { again.current = null; setFailed(false) }}>Try again</button></div></div>
  return <div class="player" ref={box}>
    <video ref={video} src={url(media.source)} poster={media.poster ? url(media.poster) : undefined} loop muted playsInline preload="metadata" aria-label={`${media.title} demonstration`} style={mirror ? 'transform:scaleX(-1)' : undefined}
      onPlay={() => { wanted.current = true; setPlaying(true) }} onPause={e => { if (!e.currentTarget.error) wanted.current = false; setPlaying(false) }} onEmptied={() => setPlaying(false)} onError={broke} onLoadedMetadata={e => { setLen(e.currentTarget.duration); e.currentTarget.playbackRate = rate; if (again.current) e.currentTarget.currentTime = again.current }} />
    <input class="seek" type="range" min={0} max={len || 1} step={.01} value={at} aria-label="Position in the clip" onInput={e => { if (video.current) video.current.currentTime = +e.currentTarget.value }} />
    <div class="player-bar">
      <button class="btn main" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { const v = video.current; if (v) v.paused ? v.play().catch(() => {}) : v.pause() }}><Icon name={playing ? 'pause' : 'play'} fill={!playing} /></button>
      <button class="btn" aria-pressed={mirror} onClick={() => setMirror(!mirror)}><Icon name="mirror" /><span class="vh">Mirror</span></button>
      <button class="btn" aria-pressed={ab[1] != null} onClick={nextMark}><Icon name="loop" />{ab[0] == null ? 'Set A' : ab[1] == null ? 'Set B' : 'Clear'}</button>
      <button class="btn" aria-label="Full screen" onClick={() => { document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.().catch(() => {}) }}><Icon name="full" /></button>
    </div>
    <div class="speeds" role="group" aria-label="Speed">{RATES.map(r => <button class="btn" aria-pressed={rate === r} onClick={() => setSpeed(r)}>{r}x</button>)}</div>
    <Checkpoints list={media.checkpoints} onPick={jump} />
  </div>
}
/** Jump chips. Shown only when somebody has marked the moments in this clip. */
export const Checkpoints = ({ list, onPick }: { list: Checkpoint[]; onPick(c: Checkpoint): void }) => (list.length === 0 ? null
  : <div class="checkpoints" role="group" aria-label="Moments in the clip">{list.map(c => <button class="chip" onClick={() => onPick(c)}>{c.label}</button>)}</div>)
/** A still drawing, for the exercises we have no clip of. */
export function Drawing({ media }: { media: Media }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <div class="player"><div class="player-msg" role="alert"><p>This drawing did not load. The written steps below still work.</p><button class="btn" onClick={() => setFailed(false)}>Try again</button></div></div>
  return <figure class="player drawing"><img src={url(media.source)} alt={`Drawing. ${media.title}`} onError={() => setFailed(true)} /></figure>
}
export const Credit = ({ media }: { media: Media }) => <p class="soft small">{media.attribution}. {media.changes ? `${media.changes}. ` : ''}<a href={media.licenceUrl} target="_blank" rel="noopener">Licence</a> · <a href={media.authorUrl} target="_blank" rel="noopener">Source</a></p>
