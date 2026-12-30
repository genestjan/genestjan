import type { ComponentChildren } from 'preact'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Checkpoint, Media } from '../contract.ts'
import { Icon } from '../ui/kit.tsx'
import { Checkpoints, Credit, RATES, url } from './Player.tsx'

// YouTube's rules, which this file keeps: its own player, at least 200 x 200 px, nothing drawn over it,
// nothing stored, and our controls sit outside it. Nothing is sent to YouTube before a tap.
// We load no script from YouTube. The frame is a plain embed, and our buttons talk to it with postMessage.
const HOST = 'https://www.youtube-nocookie.com'
const ORIGINS = [HOST, 'https://www.youtube.com']
const WAIT_MS = 12_000, ASK_MS = 250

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
  offline: 'You are offline, so the video cannot play.',
  2: 'The address of this video is wrong.',
  5: 'This video cannot play in this browser.',
  100: 'This video has been removed or made private.',
  101: 'The owner does not allow this video to play here.',
  150: 'The owner does not allow this video to play here.',
  153: 'YouTube could not tell which app is asking, so it refused to play.',
}

interface Heard { rates: number[]; rate: number; muted: boolean }
const UNHEARD: Heard = { rates: [], rate: 1, muted: false }

/** The online video. `own` is our picture of the exercise, and `fallback` is what to show when the video cannot play. */
export function YouTubePlayer({ media, own, fallback }: { media: Media; own?: Media; fallback?: ComponentChildren }) {
  const online = useOnline(), line = useId()
  const [started, setStarted] = useState(false), [error, setError] = useState<string | null>(null), [attempt, setAttempt] = useState(0)
  const [answered, setAnswered] = useState(false), [silent, setSilent] = useState(false), [heard, setHeard] = useState(UNHEARD)
  const [ab, setAb] = useState<[number | null, number | null]>([null, null]), [noPicture, setNoPicture] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null), origin = useRef(HOST), asking = useRef(0), time = useRef(0), loop = useRef(ab)
  loop.current = ab

  const post = (message: object) => frame.current?.contentWindow?.postMessage(JSON.stringify(message), origin.current)
  const command = (func: string, ...args: unknown[]) => post({ event: 'command', func, args })
  const seek = (sec: number) => { time.current = sec; command('seekTo', sec, true) }
  const listen = () => {
    clearInterval(asking.current)
    const ask = () => post({ event: 'listening', id: attempt + 1, channel: 'widget' })
    ask(); asking.current = window.setInterval(ask, ASK_MS)
  }

  useEffect(() => { if (started && !online) setError('offline') }, [started, online])
  const broken = error != null
  // A layout effect, so that we are listening before a new frame can load.
  useLayoutEffect(() => {
    if (!started || broken) return
    let known = false
    const read = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow || !ORIGINS.includes(e.origin) || typeof e.data !== 'string') return
      let data: { event?: unknown; info?: unknown }
      try { data = JSON.parse(e.data) ?? {} } catch { return }
      if (typeof data.event !== 'string') return
      origin.current = e.origin
      if (!known) {
        known = true; clearInterval(asking.current); setAnswered(true); setSilent(false)
        command('addEventListener', 'onError') // the player reports errors to those who ask for them
      }
      if (data.event === 'onError') return setError(String(data.info))
      if (typeof data.info !== 'object' || !data.info) return
      const info = data.info as { currentTime?: unknown; progressState?: { current?: unknown }; playbackRate?: unknown; muted?: unknown; availablePlaybackRates?: unknown }
      const { playbackRate: rate, muted, availablePlaybackRates: offered } = info
      // Each message holds only what changed.
      setHeard(h => ({ rates: Array.isArray(offered) ? RATES.filter(r => offered.includes(r)) : h.rates, rate: typeof rate === 'number' ? rate : h.rate, muted: typeof muted === 'boolean' ? muted : h.muted }))
      const t = info.currentTime ?? info.progressState?.current
      if (typeof t !== 'number') return
      time.current = t
      const [a, b] = loop.current
      if (a != null && b != null && (t >= b || t < a - 2)) seek(a)
    }
    addEventListener('message', read)
    // No answer is not an error: the video may well be playing. We only offer another go.
    const timer = setTimeout(() => { if (!known) setSilent(true) }, WAIT_MS)
    return () => {
      removeEventListener('message', read); clearTimeout(timer); clearInterval(asking.current)
      origin.current = HOST; time.current = 0; setAnswered(false); setSilent(false); setHeard(UNHEARD)
    }
  }, [started, broken, attempt])

  const retry = () => { if (!navigator.onLine) return; setError(null); setAb([null, null]); setAttempt(attempt + 1) }
  const mark = () => { const t = time.current; setAb(([a, b]) => (a == null ? [t, null] : b == null ? (t > a + .5 ? [a, t] : [a, null]) : [null, null])) }
  const jump = (c: Checkpoint) => { setAb([c.startSec, c.endSec]); seek(c.startSec) }
  const why = error ?? (!online && !started ? 'offline' : null)
  const credit = <p class="soft small">Video by {media.author}, on YouTube</p>
  const again = <button class="btn" onClick={retry}>Try again</button>

  if (why) return <>
    <div class="player"><div class="player-msg" role="alert"><p>{WHY[why] ?? 'This video cannot play.'} {fallback ? 'Our own version is below.' : 'The written steps below still work.'}</p>{again}</div></div>
    {fallback}{credit}
  </>
  if (!started) {
    const picture = own?.type === 'drawing' ? own.source : own?.poster
    return <>
      <div class="player yt">
        <button class="yt-tile" aria-label={`Play video: ${media.title}`} aria-describedby={line} onClick={() => setStarted(true)}>
          <span class="yt-pic">{picture && !noPicture && <img src={url(picture)} alt="" onError={() => setNoPicture(true)} />}<span class="yt-play"><Icon name="play" fill /></span></span>
          <b>{media.title}</b>
        </button>
        <p class="soft small yt-note" id={line}>Playing contacts YouTube.</p>
      </div>
      {credit}
      {picture && !noPicture && <Credit media={own!} />}
    </>
  }
  const src = `${HOST}/embed/${media.source}?${new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', autoplay: '1', origin: location.origin })}`
  return <>
    <div class="player yt">
      <div class="yt-frame"><iframe key={attempt} ref={frame} src={src} title={media.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" onLoad={listen} /></div>
      {answered && <>
        <div class="yt-bar">
          <button class="btn" onClick={() => seek(Math.max(0, time.current - 5))}>Back 5 s</button>
          <button class="btn" aria-pressed={ab[1] != null} onClick={mark}><Icon name="loop" />{ab[0] == null ? 'Set A' : ab[1] == null ? 'Set B' : 'Clear'}</button>
          <button class="btn" onClick={() => { command(heard.muted ? 'unMute' : 'mute'); setHeard({ ...heard, muted: !heard.muted }) }}><Icon name={heard.muted ? 'mute' : 'sound'} />{heard.muted ? 'Sound on' : 'Sound off'}</button>
        </div>
        {heard.rates.length > 0 && <div class="speeds" role="group" aria-label="Speed">{heard.rates.map(r => <button class="btn" aria-pressed={heard.rate === r} onClick={() => command('setPlaybackRate', r)}>{r}x</button>)}</div>}
        <Checkpoints list={media.checkpoints} onPick={jump} />
      </>}
    </div>
    {credit}
    {silent && <>
      <div class="yt-silent"><p class="soft" role="status">If the video does not play, try again. {fallback ? 'Our own version is below.' : 'The written steps below still work.'}</p>{again}</div>
      {fallback}
    </>}
  </>
}
