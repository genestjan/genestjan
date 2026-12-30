import { PROGRAMS } from '../../content.ts'
import { go, href } from '../../router.ts'
import { setSettings, useApp } from '../../state.ts'
import { Icon } from '../../ui/kit.tsx'
import { hasItems, minutes } from './data.ts'
import { missingGear } from './plan.ts'
import { gearList } from './words.ts'

export function Programs() {
  const app = useApp()
  return <main class="page wide programs">
    <div class="top"><a class="btn plain" href={href('')} aria-label="Back to Today"><Icon name="back" /></a><h1>Choose a programme</h1></div>
    <div class="program-list">{PROGRAMS.map(p => {
      const missing = missingGear(p, app.settings.equipment), times = p.days.filter(hasItems).map(minutes), low = Math.min(...times), high = Math.max(...times)
      return <section class="panel" aria-label={p.name}>
        <h2>{p.name}</h2><p>{p.goal}</p>
        <dl>
          <dt>Level</dt><dd class="num">{p.level}</dd>
          <dt>Days a week</dt><dd><span class="num">{p.daysPerWeek}</span>: {p.days.map(d => d.name).join(', ')}</dd>
          <dt>Equipment</dt><dd>{p.equipment.length ? gearList(p.equipment) : 'none'}</dd>
          <dt>Time</dt><dd>about {low === high ? low : `${low} to ${high}`} min</dd>
        </dl>
        {missing.length > 0 ? <p class="warn">You do not have: {gearList(missing)}. <a href={href('more', 'equipment')}>Change my equipment</a></p> : <p class="good"><Icon name="check" />You have what it needs</p>}
        <button class="btn" aria-label={`Choose ${p.name}`} onClick={() => void setSettings({ programId: p.id, programAt: Date.now() }).then(ok => { if (ok) go('') })}>Choose this programme</button>
      </section>
    })}</div>
  </main>
}
