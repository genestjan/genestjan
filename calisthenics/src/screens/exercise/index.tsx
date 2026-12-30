import { exercise, nameOf, offlineClip } from '../../content.ts'
import { href } from '../../router.ts'
import { startSession, state, toggleFavourite, useApp } from '../../state.ts'
import { Icon, amount } from '../../ui/kit.tsx'
import { unlockSound } from '../../device/index.ts'
import { Credit, LoopPlayer } from '../../video/Player.tsx'

export default function ExerciseScreen({ id = 'push-up' }: { id?: string }) {
  const app = useApp(), e = exercise(id)
  if (!e) return <main class="page"><h1>Exercise not found</h1></main>
  const clip = offlineClip(e.id), fav = app.favourites.some(f => f.id === id), t = e.tempo
  const start = () => { unlockSound(); void startSession({ name: e.name, blocks: [{ kind: 'Straight', rounds: e.mastery.sets, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: e.id, measure: e.measure, target: e.mastery.target, perSide: e.perSide, tempo: e.tempo, restSec: state.settings.restSec }] }] }) }
  return <main class="page">
    <div class="top"><h1>{e.name}</h1><button class="btn plain" aria-label="Favourite" aria-pressed={fav} onClick={() => toggleFavourite(id)}><Icon name="star" fill={fav} /></button></div>
    <p class="row"><span class="tag">Level {e.level}</span><span class="soft">{e.muscles.primary.join(', ')}</span></p>
    {clip?.type === 'local-loop' && <><LoopPlayer media={clip} /><Credit media={clip} /></>}
    <section class="panel"><h2>Set up</h2><ol>{e.setup.map(s => <li>{s}</li>)}</ol><h2>Do it</h2><ol>{e.steps.map(s => <li>{s}</li>)}</ol><p><b>Breathing:</b> {e.breathing}</p>{t && <p><b>Tempo:</b> <span class="num">{t.down}-{t.pause}-{t.up}-{t.top}</span> <span class="soft">(down, pause, up, top)</span></p>}</section>
    <section class="panel"><h2>Common mistakes</h2><ul>{e.mistakes.map(m => <li><b>{m.fault}.</b> {m.fix}</li>)}</ul></section>
    <section class="panel"><h2>Stay safe</h2><ul>{e.safety.map(s => <li>{s}</li>)}</ul></section>
    <section class="panel"><h2>Ready for the next step?</h2><ul>{e.readyCheck.map(s => <li>{s}</li>)}</ul></section>
    <div class="row fill">{e.easier.slice(0, 1).map(i => <a class="btn" href={href('exercise', i)}><Icon name="back" />{nameOf(i)}</a>)}{e.harder.slice(0, 1).map(i => <a class="btn" href={href('exercise', i)}>{nameOf(i)}<Icon name="next" /></a>)}</div>
    <button class="btn main big" onClick={start}>Start {e.mastery.sets} x {amount(e.mastery.target, e.measure)}</button>
  </main>
}
