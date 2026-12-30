import { useLayoutEffect, useMemo, useState } from 'preact/hooks'
import type { Exercise } from '../../contract.ts'
import { EXERCISES, nameOf, offlineClip, onlineClip } from '../../content.ts'
import { href } from '../../router.ts'
import { toggleFavourite, treeStates, useApp } from '../../state.ts'
import { CATEGORIES, EQUIPMENT, MUSCLES, StateTag, Thumb, equipmentName } from '../../ui/Exercise.tsx'
import { Icon, Sheet } from '../../ui/kit.tsx'
import { NONE, pick, type Filters } from './filter.ts'
import './library.css'

const KEPT = 'library', PLACE = 'library-scroll'
const LEVELS = [...new Set(EXERCISES.map(e => e.level))].sort((a, b) => a - b)
const GOALS = EXERCISES.filter(e => e.requires.length).map(e => ({ id: e.id, name: e.name })).sort((a, b) => a.name.localeCompare(b.name))
const KIT = ['floor', 'wall', ...EQUIPMENT]
const hasVideo = (id: string) => !!onlineClip(id) || offlineClip(id)?.type === 'local-loop'

/** The search and filters live as long as the tab does, so Back returns to the same list. */
function read(): { q: string; f: Filters } {
  try { const v = JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') as { q?: string; f?: Partial<Filters> }; return { q: v.q ?? '', f: { ...NONE, ...v.f } } } catch { return { q: '', f: NONE } }
}
const keep = (key: string, value: string) => { try { sessionStorage.setItem(key, value) } catch { /* private mode: the list simply starts afresh */ } }
const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

function Card({ e, fav }: { e: Exercise; fav: boolean }) {
  return <li class="card">
    <a href={href('exercise', e.id)} onClick={() => keep(PLACE, String(scrollY))}>
      <Thumb id={e.id} />
      <span class="card-text">
        <b>{e.name}</b>
        <span class="soft small">{e.muscles.primary.join(', ')}</span>
        <span class="card-marks"><span class="level">Level {e.level}</span><StateTag id={e.id} />{hasVideo(e.id) && <span class="soft small video"><Icon name="video" />Video</span>}</span>
      </span>
    </a>
    <button class="btn plain fav" aria-label={`Favourite ${e.name}`} aria-pressed={fav} onClick={() => toggleFavourite(e.id)}><Icon name="star" fill={fav} /></button>
  </li>
}

export default function Library() {
  const app = useApp()
  const [kept, set] = useState(read), [open, setOpen] = useState(false)
  const { q, f } = kept
  const update = (next: { q: string; f: Filters }) => { keep(KEPT, JSON.stringify(next)); set(next) }
  const change = (p: Partial<Filters>) => update({ q, f: { ...f, ...p } })
  const favourites = useMemo(() => new Set(app.favourites.map(x => x.id)), [app.favourites])
  const rows = pick(EXERCISES, q, f, favourites, treeStates())

  useLayoutEffect(() => {
    const y = Number(sessionStorage.getItem(PLACE)); sessionStorage.removeItem(PLACE)
    if (y) scrollTo(0, y)
  }, [])

  const chips: [string, Partial<Filters>][] = [
    ...f.category.map(c => [CATEGORIES.find(x => x[0] === c)![1], { category: flip(f.category, c) }] as [string, Partial<Filters>]),
    ...f.muscle.map(m => [m, { muscle: flip(f.muscle, m) }] as [string, Partial<Filters>]),
    ...f.equipment.map(x => [equipmentName(x), { equipment: flip(f.equipment, x) }] as [string, Partial<Filters>]),
  ]
  if (f.min) chips.push([`From level ${f.min}`, { min: 0 }])
  if (f.max) chips.push([`Up to level ${f.max}`, { max: 0 }])
  if (f.goal) chips.push([`Path to ${nameOf(f.goal)}`, { goal: '' }])
  if (f.fav) chips.push(['Favourites', { fav: false }])
  if (f.ready) chips.push(['Ready for me', { ready: false }])

  const groups: [string, Exercise[]][] = q.trim()
    ? [['Best matches', rows]]
    : CATEGORIES.map(([c, label]) => [label, rows.filter(e => e.category === c)] as [string, Exercise[]]).filter(g => g[1].length)
  const toggles = (legend: string, options: [string, string][], on: string[], flipIt: (v: string) => void) =>
    <fieldset class="choices"><legend>{legend}</legend>{options.map(([v, label]) => <button type="button" class="chip" aria-pressed={on.includes(v)} onClick={() => flipIt(v)}>{label}</button>)}</fieldset>

  return <main class="page wide library">
    <div class="top"><h1>Library</h1><span class="soft small num" role="status">{rows.length} of {EXERCISES.length}</span></div>
    <div class="finder">
      <label class="search"><span class="vh">Search exercises</span><Icon name="search" /><input type="search" placeholder="Search exercises" value={q} autocomplete="off" enterkeyhint="search" onInput={e => update({ q: e.currentTarget.value, f })} /></label>
      <button class="btn" onClick={() => setOpen(true)}>Filters{chips.length > 0 && <span class="count num">{chips.length}</span>}</button>
    </div>
    <div class="chips quick" role="group" aria-label="Quick filters">
      <button class="chip" aria-pressed={f.ready} onClick={() => change({ ready: !f.ready })}>Ready for me</button>
      <button class="chip" aria-pressed={f.fav} onClick={() => change({ fav: !f.fav })}>Favourites</button>
      {CATEGORIES.map(([c, label]) => <button class="chip" aria-pressed={f.category.includes(c)} onClick={() => change({ category: flip(f.category, c) })}>{label}</button>)}
    </div>
    {chips.length > 0 && <div class="active" role="group" aria-label="Active filters">
      {chips.map(([label, undo]) => <button class="chip" key={label} aria-label={`Remove filter: ${label}`} onClick={() => change(undo)}>{label}<Icon name="close" /></button>)}
      <button class="btn plain" onClick={() => change(NONE)}>Clear all</button>
    </div>}
    {rows.length === 0 && <section class="panel nothing">
      <h2>Nothing matches</h2>
      <p class="soft">{f.fav && !favourites.size ? 'You have no favourites yet. Tap the star on an exercise to keep it here.' : q.trim() ? `No exercise matches "${q.trim()}" with these filters. Try a shorter word, or clear the filters.` : 'No exercise fits all of these filters at once. Remove one, or clear them all.'}</p>
      <button class="btn main" onClick={() => update({ q: '', f: NONE })}>Show all exercises</button>
    </section>}
    {groups.map(([label, list]) => list.length > 0 && <section class="group" key={label} aria-label={label}>
      <h2>{label} <span class="soft small num">{list.length}</span></h2>
      <ul class="cards">{list.map(e => <Card key={e.id} e={e} fav={favourites.has(e.id)} />)}</ul>
    </section>)}
    {open && <Sheet title="Filters" onClose={() => setOpen(false)}>
      {toggles('Category', CATEGORIES, f.category, v => change({ category: flip(f.category, v as Filters['category'][number]) }))}
      {toggles('Main muscle', MUSCLES.map(m => [m, m]), f.muscle, v => change({ muscle: flip(f.muscle, v) }))}
      {toggles('Uses', KIT.map(x => [x, equipmentName(x)]), f.equipment, v => change({ equipment: flip(f.equipment, v) }))}
      <div class="row fill">
        <label class="field">Lowest level<select value={f.min} onChange={e => change({ min: +e.currentTarget.value })}><option value={0}>Any</option>{LEVELS.map(l => <option value={l}>{l}</option>)}</select></label>
        <label class="field">Highest level<select value={f.max} onChange={e => change({ max: +e.currentTarget.value })}><option value={0}>Any</option>{LEVELS.map(l => <option value={l}>{l}</option>)}</select></label>
      </div>
      <label class="field">Skill path to<select value={f.goal} onChange={e => change({ goal: e.currentTarget.value })}><option value="">Any skill</option>{GOALS.map(g => <option value={g.id}>{g.name}</option>)}</select></label>
      <label class="switch"><input type="checkbox" checked={f.ready} onChange={e => change({ ready: e.currentTarget.checked })} /><span>Ready for me<small class="soft">In training, and you have the equipment</small></span></label>
      <label class="switch"><input type="checkbox" checked={f.fav} onChange={e => change({ fav: e.currentTarget.checked })} /><span>Favourites only</span></label>
      <div class="row fill"><button class="btn" disabled={!chips.length} onClick={() => change(NONE)}>Clear all</button><button class="btn main" onClick={e => e.currentTarget.closest('dialog')!.close()}>Show {rows.length}</button></div>
    </Sheet>}
  </main>
}
