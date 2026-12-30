import { useEffect, useRef, useState } from 'preact/hooks'
import type { Media } from '../contract.ts'
import { Icon } from '../ui/kit.tsx'

const RATES = [.25, .5, .75, 1]
const url = (path: string) => `${import.meta.env.BASE_URL}${path}`

/** Loop player for clips we may store: speed, mirror, A to B loop, full screen. */
export function LoopPlayer({ media }: { media: Media }) {
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null)
  const [rate, setRate] = useState(1), [mirror, setMirror] = useState(false), [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false), [at, setAt] = useState(0), [len, setLen] = useState(0)
  const [ab, setAb] = useState<[number | null, number | null]>([null, null])
  useEffect(() => {
    const v = video.current; if (!v) return
    let id = 0
    const watch = () => { if (ab[0] != null && ab[1] != null && (v.currentTime >= ab[1] || v.currentTime < ab[0] - .05)) v.currentTime = ab[0]; setAt(v.currentTime); id = requestAnimationFrame(watch) }
    id = requestAnimationFrame(watch); return () => cancelAnimationFrame(id)
  }, [ab, failed])
  const setSpeed = (r: number) => { setRate(r); if (video.current) video.current.playbackRate = r }
  const nextMark = () => { const t = video.current?.currentTime ?? 0; setAb(([a, b]) => (a == null ? [t, null] : b == null ? (t > a + .15 ? [a, t] : [a, null]) : [null, null])) }
  if (failed) return <div class="player"><div class="player-msg" role="alert"><p>This clip did not load. The written steps below still work.</p><button class="btn" onClick={() => setFailed(false)}>Try again</button></div></div>
  return <div class="player" ref={box}>
    <video ref={video} src={url(media.source)} poster={media.poster ? url(media.poster) : undefined} loop muted playsInline preload="metadata" aria-label={`${media.title} demonstration`} style={mirror ? 'transform:scaleX(-1)' : undefined}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)} onLoadedMetadata={e => { setLen(e.currentTarget.duration); e.currentTarget.playbackRate = rate }} />
    <input class="seek" type="range" min={0} max={len || 1} step={.01} value={at} aria-label="Position in the clip" onInput={e => { if (video.current) video.current.currentTime = +e.currentTarget.value }} />
    <div class="player-bar">
      <button class="btn main" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { const v = video.current; if (v) v.paused ? v.play().catch(() => setFailed(true)) : v.pause() }}><Icon name={playing ? 'pause' : 'play'} fill={!playing} /></button>
      <button class="btn" aria-pressed={mirror} onClick={() => setMirror(!mirror)}><Icon name="mirror" /><span class="vh">Mirror</span></button>
      <button class="btn" aria-pressed={ab[1] != null} onClick={nextMark}><Icon name="loop" />{ab[0] == null ? 'Set A' : ab[1] == null ? 'Set B' : 'Clear'}</button>
      <button class="btn" aria-label="Full screen" onClick={() => { document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.().catch(() => {}) }}><Icon name="full" /></button>
    </div>
    <div class="speeds" role="group" aria-label="Speed">{RATES.map(r => <button class="btn" aria-pressed={rate === r} onClick={() => setSpeed(r)}>{r}x</button>)}</div>
  </div>
}
export const Credit = ({ media }: { media: Media }) => <p class="soft small">{media.attribution}. {media.changes ? `${media.changes}. ` : ''}<a href={media.licenceUrl} target="_blank" rel="noopener">Licence</a> · <a href={media.authorUrl} target="_blank" rel="noopener">Source</a></p>
