import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Checkpoint, Media } from '../contract.ts'
import { Icon } from '../ui/kit.tsx'
import { Checkpoints, Credit, RATES } from './Player.tsx'

// YouTube's rules, which this file keeps: its own player, at least 200 x 200 px, nothing drawn over it,
// nothing stored, and our controls sit outside it. Nothing is sent to YouTube before a tap.
interface YTPlayer {
  playVideo(): void; destroy(): void; getIframe(): HTMLIFrameElement; getCurrentTime(): number; seekTo(sec: number, allowSeekAhead: boolean): void
  getAvailablePlaybackRates(): number[]; setPlaybackRate(rate: number): void; isMuted(): boolean; mute(): void; unMute(): void
}
interface YTApi { Player?: new (el: HTMLElement, options: object) => YTPlayer }
type YTWindow = Window & { YT?: YTApi; YTConfig?: unknown; onYouTubeIframeAPIReady?: () => void }

const WAIT_MS = 12_000
let loading: Promise<YTApi> | null = null
/** Adds YouTube's script once. A failed try is cleared away, so the next one starts fresh. */
function loadApi(): Promise<YTApi> {
  const w = window as YTWindow
  if (w.YT?.Player) return Promise.resolve(w.YT)
  return loading ??= new Promise<YTApi>((ok, fail) => {
    const script = document.createElement('script')
    const failed = () => { clearTimeout(timer); loading = null; script.remove(); document.getElementById('www-widgetapi-script')?.remove(); delete w.YT; delete w.YTConfig; fail(new Error('YouTube did not load')) }
    const timer = setTimeout(failed, WAIT_MS)
    w.onYouTubeIframeAPIReady = () => { clearTimeout(timer); ok(w.YT!) }
    script.src = 'https://www.youtube.com/iframe_api'; script.onerror = failed
    document.head.append(script)
  })
}

export function useOnline(): boolean {
  const [online, set] = useState(navigator.onLine)
  useEffect(() => {
    const read = () => set(navigator.onLine)
    addEventListener('online', read); addEventListener('offline', read); read()
    return () => { removeEventListener('online', read); removeEventListener('offline', read) }
  }, [])
  return online
}

const WHY: Record<string, string> = {
  api: 'YouTube did not load. Something on this network may be blocking it.',
  offline: 'You are offline, so the video cannot play.',
  2: 'The address of this video is wrong.',
  5: 'This video cannot play in this browser.',
  100: 'This video has been removed or made private.',
  101: 'The owner does not allow this video to play here.',
  150: 'The owner does not allow this video to play here.',
  153: 'YouTube could not tell which app is asking, so it refused to play.',
}

/** The online video. `fallback` is what to show instead when it cannot play. */
export function YouTubePlayer({ media, fallback }: { media: Media; fallback?: ComponentChildren }) {
  const online = useOnline()
  const [started, setStarted] = useState(false), [error, setError] = useState<string | null>(null), [ready, setReady] = useState(false), [attempt, setAttempt] = useState(0)
  const [rates, setRates] = useState<number[]>([]), [rate, setRate] = useState(1), [muted, setMuted] = useState(false), [ab, setAb] = useState<[number | null, number | null]>([null, null])
  const mount = useRef<HTMLDivElement>(null), player = useRef<YTPlayer | null>(null)

  useEffect(() => { if (started && !online) setError('offline') }, [started, online])
  const broken = error != null
  useEffect(() => {
    if (!started || broken || !navigator.onLine) return
    let dead = false, made: YTPlayer | undefined
    // A frame that never answers is a failure too.
    const timer = setTimeout(() => setError('api'), WAIT_MS)
    loadApi().then(api => {
      if (dead || !mount.current) return
      const target = document.createElement('div') // YouTube swaps this for its frame, so Preact must not own it.
      mount.current.replaceChildren(target)
      made = new api.Player!(target, {
        host: 'https://www.youtube-nocookie.com', videoId: media.source, width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            if (dead || !made) return
            clearTimeout(timer); player.current = made; setReady(true)
            const offered = made.getAvailablePlaybackRates(); setRates(RATES.filter(r => offered.includes(r))); setMuted(made.isMuted())
            made.getIframe().title = media.title; made.playVideo()
          },
          onError: (e: { data: number }) => { if (!dead) { clearTimeout(timer); setError(String(e.data)) } },
          onPlaybackRateChange: (e: { data: number }) => { if (!dead) setRate(e.data) },
        },
      })
    }).catch(() => { if (!dead) { clearTimeout(timer); setError('api') } })
    return () => { dead = true; clearTimeout(timer); player.current = null; made?.destroy(); mount.current?.replaceChildren(); setReady(false); setRate(1) }
  }, [started, broken, attempt, media.source])

  useEffect(() => {
    const [a, b] = ab
    if (!ready || a == null || b == null) return
    const id = setInterval(() => { const p = player.current; if (!p) return; const t = p.getCurrentTime(); if (t >= b || t < a - 2) p.seekTo(a, true) }, 200)
    return () => clearInterval(id)
  }, [ab, ready])

  const retry = () => { if (!navigator.onLine) return; setError(null); setAb([null, null]); setAttempt(attempt + 1) }
  const mark = () => { const t = player.current?.getCurrentTime() ?? 0; setAb(([a, b]) => (a == null ? [t, null] : b == null ? (t > a + .5 ? [a, t] : [a, null]) : [null, null])) }
  const jump = (c: Checkpoint) => { setAb([c.startSec, c.endSec]); player.current?.seekTo(c.startSec, true) }
  const why = error ?? (!online && !started ? 'offline' : null)
  const links = <>
    <div class="player-links">
      <a class="btn" href={media.authorUrl} target="_blank" rel="noopener">Channel: {media.author}</a>
      <a class="btn" href={`https://www.youtube.com/watch?v=${media.source}`} target="_blank" rel="noopener">Watch on YouTube</a>
    </div>
    <Credit media={media} />
  </>

  if (why) return <>
    <div class="player"><div class="player-msg" role="alert"><p>{WHY[why] ?? 'This video cannot play.'} {fallback ? 'The picture below still works.' : 'The written steps below still work.'}</p><button class="btn" onClick={retry}>Try again</button></div></div>
    {fallback}{links}
  </>
  if (!started) return <>
    <div class="player yt"><div class="player-msg yt-tile"><p><b>{media.title}</b></p><p class="soft">{media.author}</p><button class="btn main" onClick={() => setStarted(true)}><Icon name="play" fill />Play video</button><p class="soft small">Tapping play contacts YouTube.</p></div></div>
    {links}
  </>
  return <>
    <div class="player yt">
      <div class="yt-frame" ref={mount} />
      {!ready && <p class="soft small yt-wait" role="status">Loading the video...</p>}
      {ready && <>
        <div class="yt-bar">
          <button class="btn" onClick={() => { const p = player.current; if (p) p.seekTo(Math.max(0, p.getCurrentTime() - 5), true) }}>Back 5 s</button>
          <button class="btn" aria-pressed={ab[1] != null} onClick={mark}><Icon name="loop" />{ab[0] == null ? 'Set A' : ab[1] == null ? 'Set B' : 'Clear'}</button>
          <button class="btn" onClick={() => { const p = player.current; if (!p) return; muted ? p.unMute() : p.mute(); setMuted(!muted) }}><Icon name={muted ? 'mute' : 'sound'} />{muted ? 'Sound on' : 'Sound off'}</button>
        </div>
        <div class="speeds" role="group" aria-label="Speed">{rates.map(r => <button class="btn" aria-pressed={rate === r} onClick={() => player.current?.setPlaybackRate(r)}>{r}x</button>)}</div>
        <Checkpoints list={media.checkpoints} onPick={jump} />
      </>}
    </div>
    {links}
  </>
}
