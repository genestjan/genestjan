import { useState } from 'preact/hooks'
import type { Media } from '../contract.ts'
import { offlineClip, onlineClip } from '../content.ts'
import { Credit, Drawing, LoopPlayer } from './Player.tsx'
import { YouTubePlayer } from './YouTube.tsx'

const Own = ({ media }: { media: Media }) => <>{media.type === 'local-loop' ? <LoopPlayer media={media} /> : <Drawing media={media} />}{media.note && <p>{media.note}</p>}<Credit media={media} /></>

/** Whether there is anything to show for an exercise besides its written steps. */
export const hasMedia = (id: string) => !!(onlineClip(id) || offlineClip(id))

/** Every way of seeing one exercise: the online video, or our own clip or drawing. With neither, nothing: no empty box. */
export function ExerciseMedia({ exerciseId, compact }: { exerciseId: string; compact?: boolean }) {
  // The key gives each exercise a fresh player, and keeps it through the parent's re-renders.
  if (!hasMedia(exerciseId)) return null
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
      : online && <YouTubePlayer media={online} own={own} fallback={own && <Own media={own} />} />}
  </div>
}
