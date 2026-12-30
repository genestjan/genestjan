import { useEffect, useState } from 'preact/hooks'
import type { Program } from '../../contract.ts'
import { EXERCISES, PROGRAMS, offlineClip } from '../../content.ts'
import { useApp } from '../../state.ts'
import { clearMedia, keepStorage, saveMedia, savedMedia, usage, type Usage } from '../../storage/cache.ts'
import { count, size } from './words.ts'

const idsOf = (p: Program) => [...new Set(p.days.flatMap(d => d.blocks.flatMap(b => b.items.map(i => i.exerciseId))))]

export function Storage() {
  const app = useApp()
  const [used, setUsed] = useState<Usage | null>(null), [have, setHave] = useState<string[]>([]), [kept, setKept] = useState<boolean | null>(null)
  const [pick, setPick] = useState(''), [progress, setProgress] = useState<[number, number] | null>(null), [message, setMessage] = useState('')
  const look = () => { usage().then(setUsed, () => setMessage('This browser will not say how much space is used.')); savedMedia().then(setHave, () => {}) }
  useEffect(() => { look(); navigator.storage?.persisted?.().then(setKept, () => {}) }, [])
  const programs = [...PROGRAMS, ...app.routines], chosen = programs.find(p => p.id === pick)
  const all = EXERCISES.filter(e => offlineClip(e.id)).length, saved = have.filter(id => offlineClip(id)).length

  async function save() {
    setMessage(''); setProgress([0, 1])
    try {
      const { saved, failed } = await saveMedia(chosen ? idsOf(chosen) : EXERCISES.map(e => e.id), (done, total) => setProgress([done, total]))
      setMessage(failed.length ? `Saved ${count(saved, 'file')}. ${count(failed.length, 'file')} did not save. Check your connection and free space, then try again.` : `Done. ${count(saved, 'file')} ready to use with no connection.`)
    } catch { setMessage('Nothing was saved. Your phone may be out of space.') }
    setProgress(null); look()
  }
  return <>
    <section class="panel"><h2>Space used</h2>
      {used ? <dl class="sizes"><dt>App</dt><dd class="num">{size(used.app)}</dd><dt>Clips</dt><dd class="num">{size(used.clips)}</dd><dt>Drawings</dt><dd class="num">{size(used.drawings)}</dd></dl> : <p class="soft">Counting</p>}
      {used?.estimate && <p class="soft small">The browser reports {size(used.estimate.usage)} used by this whole website, of {size(used.estimate.quota)} allowed.</p>}
      <p class="soft small">Your workouts take very little space.</p></section>
    <section class="panel"><h2>Save clips for offline</h2>
      <p>{saved} of {all} exercises with an offline clip or drawing are saved.</p>
      <p class="soft">YouTube videos cannot be saved. They always need a connection.</p>
      <label class="field">What to save<select value={pick} onChange={e => setPick(e.currentTarget.value)}><option value="">Everything</option>{programs.map(p => <option value={p.id}>{p.name}</option>)}</select></label>
      <button class="btn main" disabled={!!progress} onClick={() => void save()}>Save for offline</button>
      {progress && <progress max={progress[1]} value={progress[0]} aria-label="Saving clips" />}
      {message && <p role="status">{message}</p>}
      <button class="btn" disabled={!!progress} onClick={() => void clearMedia().then(() => { setMessage('Saved clips and drawings cleared.'); look() })}>Clear saved clips</button></section>
    <section class="panel"><h2>Keep my data</h2>
      <p>A phone that is short of space may clear website data. You can ask the browser to keep yours. A backup is still the safest copy.</p>
      {kept ? <p role="status">The browser has agreed to keep your data.</p> : <button class="btn" onClick={() => void keepStorage().then(ok => { setKept(ok); if (!ok) setMessage('The browser did not agree this time. Installing the app to your home screen often helps.') })}>Ask to keep storage</button>}</section>
  </>
}
