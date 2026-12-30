import { useState } from 'preact/hooks'
import type { Ops } from '../../contract.ts'
import { EngineError } from '../../engine/client.ts'
import { ask, restore, state } from '../../state.ts'
import { showDay, dayText } from '../today/dates.ts'
import { saveBackup } from './files.ts'
import { forgetAll } from '../builder/keep.ts'
import { MAX_BACKUP_BYTES, count, refusal } from './words.ts'

type Checked = Ops['backup.check'][1]
const KINDS = [['sets', 'Sets'], ['sessions', 'Workouts'], ['routines', 'Your routines'], ['favourites', 'Favourites'], ['overrides', 'Skill marks'], ['checkins', 'Check-ins']] as const

/** Choose a file, see what it would replace, then replace. Nothing changes until the last tap. */
export function Restore({ onDone }: { onDone?: () => void }) {
  const [found, setFound] = useState<Checked | null>(null), [error, setError] = useState(''), [saved, setSaved] = useState(false), [done, setDone] = useState(false)
  const hasData = KINDS.some(([k]) => state[k].length > 0)

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0]; input.value = ''
    if (!file) return
    setFound(null); setError(''); setSaved(false); setDone(false)
    if (file.size > MAX_BACKUP_BYTES) return setError('This file is larger than 25 MB, so it is not a backup from this app.')
    if (!file.size) return setError('This file is empty.')
    try { setFound(ask('backup.check', { text: await file.text() })) } catch (e) { setError(e instanceof EngineError ? refusal(e.problem) : 'This file could not be read.') }
  }
  async function replace() {
    if (state.live) return setError('Finish or end your workout first, then restore.')
    if (!await restore(found!.backup.data)) return setError(state.live ? 'Finish or end your workout first, then restore.' : 'The backup was not restored. Your data is as it was.')
    // drafts of the old routines must not come back over the restored ones
    forgetAll(); setFound(null); setDone(true); onDone?.()
  }
  return <div class="restore">
    <label class="field">Restore a backup<input type="file" accept=".json,application/json,text/plain" onChange={e => void choose(e.currentTarget)} /></label>
    {error && <p class="form-error" role="alert">{error}</p>}
    {done && <p role="status">Backup restored.</p>}
    {found && <section class="panel" aria-label="What is in this backup">
      <p><b>Saved {showDay(dayText(new Date(found.backup.exportedAt)), { day: 'numeric', month: 'long', year: 'numeric' })}</b></p>
      <table class="counts"><thead><tr><th scope="col">Kind</th><th scope="col">In the file</th><th scope="col">On this phone</th></tr></thead>
        <tbody>{KINDS.map(([k, name]) => <tr><th scope="row">{name}</th><td class="num">{found.backup.data[k].length}</td><td class="num">{state[k].length}</td></tr>)}</tbody></table>
      <p>Restoring replaces everything on this phone with what is in the file, settings included.</p>
      {hasData && <button type="button" class="btn" onClick={() => void saveBackup().then(() => setSaved(true))}>Save current data first</button>}
      {saved && <p class="soft" role="status">Your current data was saved as a file.</p>}
      <button type="button" class="btn main" onClick={() => void replace()}>Replace with {count(found.backup.data.sets.length, 'set')} from the file</button>
      <button type="button" class="btn" onClick={() => setFound(null)}>Cancel</button>
    </section>}
  </div>
}
