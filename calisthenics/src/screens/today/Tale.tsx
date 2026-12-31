/** The top of the home page: where the story stands, drawn. */
import { useState } from 'preact/hooks'
import { nameOf } from '../../content.ts'
import { unlockSound } from '../../device/index.ts'
import { href } from '../../router.ts'
import { startSession, storyNow, useApp } from '../../state.ts'
import { EPISODES, KEEPERS, fightDay, foeNow, sceneOf, unread, worn } from '../../story.ts'
import { Bar } from '../../ui/Game.tsx'
import { Icon } from '../../ui/kit.tsx'
import { Stage } from '../../ui/Stage.tsx'

/** `lead`: the fight is what to do today, so its button is the big one. */
export function Tale({ today, lead }: { today: string; lead: boolean }) {
  const app = useApp(), tale = storyNow(today), foe = foeNow(), episode = unread(), look = app.settings.look, [busy, setBusy] = useState(false)
  const day = foe && !foe.fallen && app.settings.scenesRead > 0 ? fightDay(foe.keeper) : null, tired = tale.today.hits >= tale.today.most
  const next = KEEPERS[app.settings.freed.length], shot = foe?.keeper.id === 'slab' ? 'ready' : 'roof'
  const fight = async () => { if (busy || !day) return; setBusy(true); unlockSound(); await startSession(day, 'story', 0); setBusy(false) }
  return <section class={`panel tale ${look ? 'drawn' : ''}`} aria-label="Story">
    {look && <Stage class="poster" look={look} gifts={worn()} keeper={foe?.keeper.id ?? null} fps={15} frame={(s, dt) => { if (s.projector.can(shot)) s.projector.show(shot, s.theatre.time, dt) }} />}
    <div class="told">
      {episode ? <><p class="eyebrow">New episode</p><h2>{sceneOf(episode)!.title}</h2><a class={`btn ${lead ? '' : 'main'} big`} href={href('story', episode)}><Icon name="book" />Read it</a></>
        : foe ? <><p class="eyebrow">{foe.keeper.place}</p><h2>{foe.keeper.name}</h2></>
        : next ? <><p class="eyebrow">Tomorrow</p><h2>Something is coming</h2><p>It is still a shape in the dark. {next.hint}</p></> : <><p class="eyebrow">The end of the season</p><h2>Everybody is out</h2></>}
      {foe && !foe.fallen && <div class="health"><p class="row between"><span>{episode ? foe.keeper.name : 'Its health'}</span><b class="num">{foe.left} / {foe.health}</b></p><Bar value={foe.left / foe.health} label={`${foe.keeper.name}: health left`} />
        {!episode && <p class="small">{tired ? 'That is all it can take today. Rest. More sets are still saved.' : `Every set you finish lands on it. Weak to: ${foe.weak.map(id => nameOf(id).toLowerCase()).join(', ')}.`}</p>}</div>}
      {day && !app.live && !tired && <button class={`btn ${lead ? 'main' : ''} big`} disabled={busy} onClick={() => void fight()}><Icon name="play" fill />Fight {foe!.keeper.name}</button>}
      <p class="row links-row">{!look && <a class="btn" href={href('story', 'look')}>Make my character</a>}{app.settings.scenesRead > 0 && <a class="btn plain" href={href('story')}>{app.settings.scenesRead >= EPISODES.length ? 'Read the story again' : 'All episodes'}</a>}</p>
    </div>
  </section>
}
