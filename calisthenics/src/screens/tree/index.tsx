import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Category, NodeState } from '../../contract.ts'
import { NODES, nameOf, node } from '../../content.ts'
import { href } from '../../router.ts'
import { treeStates, useApp } from '../../state.ts'
import { CATEGORIES, StateTag } from '../../ui/Exercise.tsx'
import { Sheet } from '../../ui/kit.tsx'
import { Progress, TrainAnyway, lacking, met, needsKit, standard } from '../exercise/shared.tsx'
import { PanZoom } from './PanZoom.tsx'
import { Sky } from './Sky.tsx'
import './tree.css'

const read = (key: string) => { try { return sessionStorage.getItem(key) } catch { return null } }
const keep = (key: string, value: string) => { try { sessionStorage.setItem(key, value) } catch { /* private mode: the choice is simply not remembered */ } }
/** The category and the view are remembered, so Back returns to the same picture. */
function useKept<T extends string>(key: string, start: T): [T, (v: T) => void] {
  const [v, set] = useState(() => (read(key) as T | null) ?? start)
  return [v, (next: T) => { keep(key, next); set(next) }]
}
function useMedia(query: string): boolean {
  const [on, set] = useState(() => matchMedia(query).matches)
  useEffect(() => { const m = matchMedia(query), f = () => set(m.matches); m.addEventListener('change', f); f(); return () => m.removeEventListener('change', f) }, [query])
  return on
}
const named = (id: string) => (needsKit(node(id)!) ? `${nameOf(id)} (${needsKit(node(id)!)})` : nameOf(id))
const inCategory = (c: Category) => NODES.filter(n => n.category === c)

function Details({ id, s, states, onClose }: { id: string; s: NodeState; states: Map<string, NodeState>; onClose(): void }) {
  const n = node(id)!, kit = lacking(n)
  return <Sheet title={n.name} onClose={onClose}>
    <p class="row"><StateTag id={id} /><span class="soft">Level {n.level}</span></p>
    <Progress percent={s.percent} label={`Progress on ${n.name}`} />
    {!s.available && <p class="nokit">You do not have the equipment: {kit.join(', ')}.</p>}
    <div><h3>To unlock</h3>
      {n.requires.length === 0 ? <p class="soft">Nothing. This is a starting point.</p> : <ul>{n.requires.map(r => <li key={r}>
        <a href={href('exercise', r)}>{nameOf(r)}</a>: {standard(node(r)!)}. <b>{states.get(r)?.state === 'Mastered' ? 'Done.' : met(r, s, states) ? 'Not needed: you do not have its equipment.' : 'Still to do.'}</b>{states.get(r)?.state !== 'Mastered' && !met(r, s, states) && needsKit(node(r)!) && ` It ${needsKit(node(r)!)}.`}
      </li>)}</ul>}
    </div>
    <div><h3>To master</h3><p>{standard(n)}, with good form.</p></div>
    {s.state === 'Locked' && s.missing.length > 0 && <p><b>Missing:</b> {s.missing.map(named).join(', ')}.</p>}
    <TrainAnyway id={id} s={s} />
    <a class="btn main" href={href('exercise', id)}>Open exercise</a>
  </Sheet>
}

function List({ states, open }: { states: Map<string, NodeState>; open(id: string): void }) {
  return <div class="tree-list">{CATEGORIES.map(([c, label]) => <section key={c} aria-label={label}>
    <h2>{label} <Count list={inCategory(c)} states={states} /></h2>
    <ul>{inCategory(c).map(n => {
      const s = states.get(n.id)!, kit = lacking(n)
      return <li class="panel" key={n.id}>
        <h3><a href={href('exercise', n.id)}>{n.name}</a></h3>
        <p class="row"><StateTag id={n.id} /><span class="soft small">Level {n.level} · {s.percent}% of the standard</span></p>
        <p class="small">To master: {standard(n)}.</p>
        {n.requires.length > 0 && <p class="small soft">Needs: {n.requires.map(nameOf).join(', ')}.</p>}
        {s.state === 'Locked' && s.missing.length > 0 && <p class="small">Missing: {s.missing.map(named).join(', ')}.</p>}
        {!s.available && <p class="small nokit">You do not have the equipment: {kit.join(', ')}.</p>}
        <button class="btn" aria-label={`Details: ${n.name}`} onClick={() => open(n.id)}>Details</button>
      </li>
    })}</ul>
  </section>)}</div>
}
const Count = ({ list, states }: { list: typeof NODES; states: Map<string, NodeState> }) =>
  <span class="tally"><span class="num">{list.filter(n => states.get(n.id)?.state === 'Mastered').length}/{list.length}</span> mastered</span>

export default function Tree() {
  useApp()
  const states = treeStates(), wide = useMedia('(min-width:1100px)')
  const [view, setView] = useKept<'sky' | 'list'>('tree-view', 'sky')
  const [cat, setCat] = useKept<Category>('tree-category', 'push')
  const [chosen, setChosen] = useState<string | null>(null)
  const path = useMemo(() => inCategory(cat), [cat])
  const s = chosen ? states.get(chosen) : undefined

  return <main class="page wide tree">
    <div class="top"><h1>Skill Forge</h1>
      <div class="switcher" role="group" aria-label="View">
        <button class="btn" aria-pressed={view === 'sky'} onClick={() => setView('sky')}>Map</button>
        <button class="btn" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
      </div>
    </div>
    {view === 'list' ? <List states={states} open={setChosen} /> : wide
      ? <PanZoom><Sky items={NODES} lanes={CATEGORIES} states={states} onPick={setChosen} /></PanZoom>
      : <>
        <div class="cats" role="group" aria-label="Category">{CATEGORIES.map(([c, label]) => <button class="chip" aria-pressed={cat === c} onClick={() => setCat(c)}><span>{label}</span><span class="num">{inCategory(c).filter(n => states.get(n.id)?.state === 'Mastered').length}/{inCategory(c).length}</span></button>)}</div>
        <p class="soft small">{CATEGORIES.find(x => x[0] === cat)![1]}: <Count list={path} states={states} />. Tap a ring for the standard.</p>
        <div class="sky phone"><Sky items={path} lanes={CATEGORIES.filter(x => x[0] === cat)} states={states} onPick={setChosen} /></div>
      </>}
    {view === 'sky' && <ul class="legend small soft" aria-label="Key">
      <li><i class="key Locked" />Locked</li><li><i class="key Training" />Training</li><li><i class="key Mastered" />Mastered</li><li><i class="key line" />Requirement met</li>
      {!wide && <li><b>+1</b> also needs another category</li>}
    </ul>}
    {chosen && s && <Details key={chosen} id={chosen} s={s} states={states} onClose={() => setChosen(null)} />}
  </main>
}
