import { useState } from 'preact/hooks'
import { unlockSound } from '../../device/index.ts'
import { LOOK } from '../../look.ts'
import { go, href } from '../../router.ts'
import { setSettings, startSession, storyNow, useApp } from '../../state.ts'
import { EPISODES, fightDay, foeNow, sceneOf, worn } from '../../story.ts'
import { Maker } from '../../ui/Maker.tsx'
import { Reader } from '../../ui/Reader.tsx'

/** The story: one episode, the list of them, or the character. */
export default function Story({ id }: { id?: string }) {
  const app = useApp(), at = EPISODES.indexOf(id ?? '')
  if (id === 'look') return <Character />
  // a scene that follows a fight can be read again once the fight is won
  const open = id === 'origins' || (at < 0 ? app.settings.freed.length > 0 : at < storyNow().episodes)
  return id && sceneOf(id) && open ? <Episode key={id} id={id} /> : <List />
}

/** Read again, the prologue runs straight on through the push-up. */
const whole = (id: string) => { const s = sceneOf(id)!, more = id === 'prologue' && sceneOf('awake'); return more ? { ...s, panels: [...s.panels, ...more.panels] } : s }
function Episode({ id }: { id: string }) {
  const app = useApp(), scene = whole(id), at = EPISODES.indexOf(id), foe = foeNow(), day = foe && !foe.fallen ? fightDay(foe.keeper) : null, tale = storyNow()
  const read = () => (at >= 0 && at >= app.settings.scenesRead ? setSettings({ scenesRead: at + 1 }) : Promise.resolve(true))
  // the fight is offered after the newest episode only, and never when today's hits have all landed
  const fight = day && at === EPISODES.length - 1 && !app.live && tale.today.hits < tale.today.most
  return <Reader scene={scene} look={app.settings.look} gifts={worn()}>
    {fight && <button class="btn main big" onClick={() => { unlockSound(); void read().then(ok => { if (ok) void startSession(day, 'story', 0) }) }}>Fight {foe!.keeper.name}</button>}
    {fight && <p class="small">About 5 minutes. Three rounds: duck, push-up, jab and cross. No equipment. Stop any time and what you did still counts.</p>}
    <button class={`btn ${fight ? '' : 'main'} big`} onClick={() => void read().then(ok => { if (ok) go('') })}>{fight ? 'Later' : 'Done'}</button>
  </Reader>
}
function List() {
  const app = useApp(), open = storyNow().episodes
  return <main class="page"><div class="top"><a class="btn plain" href={href('')} aria-label="Back to Today">Back</a><h1>The story</h1></div>
    <ol class="picks" style="list-style:none;margin:0;padding:0">{sceneOf('origins') && <li><a class="btn big" href={href('story', 'origins')}>Before: {sceneOf('origins')!.title}</a></li>}{EPISODES.map((id, i) => <li>{i < open ? <a class="btn big" href={href('story', id)}>{i + 1}. {sceneOf(id)!.title}{i >= app.settings.scenesRead ? ' (new)' : ''}</a> : <p class="soft">{i + 1}. Not open yet</p>}</li>)}
      {app.settings.freed.length > 0 && <li><a class="btn big" href={href('story', 'free-slab')}>{sceneOf('free-slab')!.title}</a></li>}</ol>
    <a class="btn" href={href('story', 'look')}>Change my character</a>
  </main>
}
function Character() {
  const app = useApp(), [look, setLook] = useState(app.settings.look ?? LOOK)
  return <main class="page"><h1>Your character</h1><Maker value={look} gifts={worn()} onChange={setLook} />
    <button class="btn main big" onClick={() => void setSettings({ look }).then(ok => { if (ok) go('') })}>This is me</button><a class="btn" href={href('')}>Keep the old one</a></main>
}
