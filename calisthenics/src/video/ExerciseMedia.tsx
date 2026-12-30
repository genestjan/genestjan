import { useState } from 'preact/hooks'
import type { Media } from '../contract.ts'
import { offlineClip, onlineClip } from '../content.ts'
import { Credit, Drawing, LoopPlayer } from './Player.tsx'
import { YouTubePlayer } from './YouTube.tsx'

const Own = ({ media }: { media: Media }) => <>{media.type === 'local-loop' ? <LoopPlayer media={media} /> : <Drawing media={media} />}{media.note && <p>{media.note}</p>}<Credit media={media} /></>

/** Every way of seeing one exercise: the online video, our own clip or drawing, or a plain "read the steps". */
export function ExerciseMedia({ exerciseId, compact }: { exerciseId: string; compact?: boolean }) {
  // The key gives each exercise a fresh player, and keeps it through the parent's re-renders.
  return <Choice key={exerciseId} exerciseId={exerciseId} compact={compact} />
}
function Choice({ exerciseId, compact }: { exerciseId: string; compact?: boolean }) {
  const online = onlineClip(exerciseId), own = offlineClip(exerciseId)
  // A moving clip of our own comes first, as it needs no connection and contacts nobody. A still drawing does not beat a video.
  const [useOwn, setUseOwn] = useState(own?.type === 'local-loop' || !online)
  return <div class={compact ? 'media compact' : 'media'}>
    {online && own && <div class="media-switch" role="group" aria-label="Demonstration">
      <button class="btn" aria-pressed={!useOwn} onClick={() => setUseOwn(false)}>Online video</button>
      <button class="btn" aria-pressed={useOwn} onClick={() => setUseOwn(true)}>{own.type === 'drawing' ? 'Offline drawing' : 'Offline clip'}</button>
    </div>}
    {useOwn && own ? <Own media={own} />
      : online ? <YouTubePlayer media={online} own={own} fallback={own && <Own media={own} />} />
        : <div class="player"><div class="player-msg"><p>There is no video or drawing for this exercise yet. Only the written steps are available.</p></div></div>}
  </div>
}
