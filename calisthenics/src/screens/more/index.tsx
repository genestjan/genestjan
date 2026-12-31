import { useEffect, useState } from 'preact/hooks'
import { version } from '../../../package.json'
import { MEDIA, nameOf } from '../../content.ts'
import { unlockSound } from '../../device/index.ts'
import { applyUpdate, onUpdateReady } from '../../offline.ts'
import { go, href } from '../../router.ts'
import { eraseAll, setSettings, useApp } from '../../state.ts'
import { clearMedia } from '../../storage/cache.ts'
import { Icon, Stepper } from '../../ui/kit.tsx'
import { BaselineFields, Preferences, Result, Segments, Starts, noAnswers, placement, saveSetup, unanswered } from '../onboarding/setup.tsx'
import { showDay, dayText } from '../today/dates.ts'
import { canShare, saveBackup, saveCsv, shareBackup } from './files.ts'
import { LICENCES } from './licences.ts'
import { Restore } from './Restore.tsx'
import { Storage } from './Storage.tsx'
import { GOOGLE_PRIVACY, Out, PrivacyText, SafetyText, TERMS } from './text.tsx'
import { count, needsBackup } from './words.ts'
import { forgetAll } from '../builder/keep.ts'
import './more.css'

function Settings() {
  const app = useApp(), s = app.settings
  return <>
    <Preferences value={s} onChange={p => void setSettings(p)} />
    <section class="panel"><h2>Music and effects</h2><p class="soft small">With Sound off, everything is silent.</p>
      {([['Music', 'music'], ['Fight sounds', 'effects']] as const).map(([label, key]) => <div><b>{label}</b><Stepper label={label} value={s[key]} min={0} max={100} step={10} onChange={v => { unlockSound(); void setSettings({ [key]: v }) }} /></div>)}</section>
    <Segments label="Automatic rest" value={s.autoRest ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={v => void setSettings({ autoRest: v === 'on' })} />
    <section class="panel"><h2>Rest between sets</h2><Stepper label="Rest seconds" unit="s" value={s.restSec} min={0} max={600} step={15} onChange={restSec => void setSettings({ restSec })} /></section>
  </>
}
function Baseline() {
  const app = useApp()
  const [answers, setAnswers] = useState(noAnswers), [shown, setShown] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false)
  if (app.live) return <p>Finish or end your workout first. Then you can check your starting point again.</p>
  const place = shown ? placement(answers) : null
  if (saved) return <><p role="status">Your new starting point is saved.</p><a class="btn main" href={href('')}>Go to Today</a></>
  if (place) return <>
    <Starts starts={place.starts} /><Result mastered={place.mastered} />
    <button class="btn main big" onClick={() => void saveSetup({}, place.mastered).then(ok => { if (ok) setSaved(true) })}>Use this starting point</button>
    <button class="btn" onClick={() => setShown(false)}>Change my answers</button>
  </>
  return <form noValidate class="stack" onSubmit={e => {
    e.preventDefault()
    const missing = unanswered(answers)
    if (missing.length) return setError(`Give a number or tick "I don't know" for: ${missing.join(', ')}.`)
    setError(''); setShown(true)
  }}>
    <p class="soft">Your logged sets and the skills you marked yourself stay as they are. Only the marks from your earlier check are replaced.</p>
    <BaselineFields value={answers} onChange={setAnswers} />
    {error && <p class="form-error" role="alert">{error}</p>}
    <button type="submit" class="btn main big">See my starting point</button>
  </form>
}
function Backup() {
  const app = useApp(), [message, setMessage] = useState('')
  const last = app.settings.lastBackupAt
  return <>
    <section class="panel"><h2>Save a backup</h2>
      <p>{last ? `Last backup: ${showDay(dayText(new Date(last)), { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'You have not saved a backup yet.'} A backup is one file with all your training data. Keep it somewhere other than this phone.</p>
      <button class="btn main" onClick={() => void saveBackup().then(() => setMessage('Backup file saved to your downloads.'))}>Save backup file</button>
      {canShare() && <button class="btn" onClick={() => void shareBackup().then(r => setMessage(r === 'shared' ? 'Backup shared.' : r === 'refused' ? 'Your phone would not share this file. Use “Save backup file” instead.' : ''))}>Share backup</button>}
      {message && <p role="status">{message}</p>}</section>
    <section class="panel"><h2>Bring a backup back</h2><Restore /></section>
    <section class="panel"><h2>Spreadsheet</h2><p>A CSV file with one row for every set. It is for reading, and cannot be restored.</p><button class="btn" onClick={saveCsv}>Export CSV</button></section>
  </>
}
/** What the library and the skill tree remember until the app is closed. */
function forgetViews() {
  try { for (const k of ['library', 'library-scroll', 'tree-view', 'tree-category']) sessionStorage.removeItem(k) } catch { /* private mode: nothing was kept */ }
}
function Erase() {
  const app = useApp(), [word, setWord] = useState(''), [error, setError] = useState('')
  if (app.live) return <p>Finish or end your workout first. Then you can erase your data.</p>
  async function erase() {
    if (!await eraseAll()) return setError('Nothing was erased. Try again.')
    forgetAll(); forgetViews(); await clearMedia().catch(() => {}); go('')
  }
  return <form class="stack" onSubmit={e => { e.preventDefault(); if (word.trim().toUpperCase() === 'ERASE') void erase() }}>
    <p>This removes every set, workout, routine, check-in and setting from this phone, and the saved clips. It cannot be undone. Backup files you saved are not touched.</p>
    <a class="btn" href={href('more', 'backup')}>Save a backup first</a>
    <label class="field">Type ERASE to confirm<input value={word} onInput={e => setWord(e.currentTarget.value)} autocomplete="off" autocapitalize="characters" /></label>
    {error && <p class="form-error" role="alert">{error}</p>}
    <button type="submit" class="btn main big" disabled={word.trim().toUpperCase() !== 'ERASE'}>Erase everything</button>
  </form>
}
function Credits() {
  const groups: [string, typeof MEDIA][] = [['Drawings', MEDIA.filter(m => m.type === 'drawing')], ['Offline clips', MEDIA.filter(m => m.type === 'local-loop')], ['YouTube videos', MEDIA.filter(m => m.type === 'embed-iframe')]]
  return <>
    <section class="panel"><h2>Pictures and videos</h2><p>Thank you to the people who made these. YouTube videos belong to their channels and play only in YouTube's own player.</p>
      {groups.map(([name, list]) => <details><summary>{name} ({list.length})</summary><ul class="credits">{list.map(m => <li>
        <b>{nameOf(m.exerciseId)}</b><br />{m.attribution}.{m.changes && ` Changes: ${m.changes}.`}<br />
        <Out href={m.authorUrl}>{m.author}</Out> · <Out href={m.licenceUrl}>{m.licence}</Out>
      </li>)}</ul></details>)}</section>
    <section class="panel"><h2>Movement</h2><p>The punches and kicks are based on recordings of a trained fighter: Open Motion Project by ACCAD/The Ohio State University. Changes: moved to our own character, with hands, gaze, stance and timing set by us.</p>
      <p><Out href="https://accad.osu.edu/research/motion-lab/mocap-system-and-data">Source</Out> · <Out href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</Out></p></section>
    <section class="panel"><h2>Fonts and software</h2>{LICENCES.map(([name, note, url, text]) => <div class="licence"><h3>{name}</h3><p>{note} <Out href={url}>Source</Out></p><LicenceText name={name} text={text} /></div>)}</section>
  </>
}
/** The long texts are loaded only when they are opened. */
function LicenceText({ name, text }: { name: string; text: (typeof LICENCES)[number][3] }) {
  const [body, setBody] = useState(typeof text === 'string' ? text : '')
  const open = () => { if (!body && typeof text !== 'string') text().then(m => setBody(m.default), () => setBody('This text did not load. Check your connection and reload the app.')) }
  return <details onToggle={e => { if (e.currentTarget.open) open() }}><summary>{name} licence text</summary><pre tabIndex={0}>{body || 'Loading.'}</pre></details>
}
function About() {
  const [update, setUpdate] = useState(false), app = useApp()
  useEffect(() => onUpdateReady(() => setUpdate(true)), [])
  return <section class="panel"><h2>Blood Calisthenics</h2><p>Master gravity.</p><p>Version <span class="num">{version}</span></p>
    {update && !app.live && <button class="btn main" onClick={applyUpdate}>Update ready, restart</button>}
    <p class="soft small">Not medical advice. Training targets are our own coaching defaults.</p></section>
}

const PAGES: Record<string, [title: string, note: string, page: () => preact.JSX.Element]> = {
  settings: ['Settings', 'Theme, sound and rest', Settings],
  baseline: ['Check my starting point again', 'A few questions, one minute', Baseline],
  backup: ['Backup and export', 'Save, restore or export your data', Backup],
  storage: ['Storage and offline', 'Save clips and see space used', Storage],
  privacy: ['Privacy', 'What stays on your phone, and YouTube', () => <section class="panel"><PrivacyText /></section>],
  safety: ['Safety', 'Read before you train', () => <section class="panel"><SafetyText /></section>],
  credits: ['Credits and licences', 'Who made the pictures and software', Credits],
  about: ['About', `Version ${version}`, About],
  erase: ['Erase everything', 'Start again from nothing', Erase],
}

export default function More({ id }: { id?: string }) {
  const app = useApp(), found = id ? PAGES[id] : undefined
  useEffect(() => { document.title = found ? `${found[0]} · Blood Calisthenics` : 'Blood Calisthenics' }, [id])
  if (found) {
    const [title, , Page] = found
    return <main class="page more"><div class="top"><a class="btn plain" href={href('more')} aria-label="Back to More"><Icon name="back" /></a><h1>{title}</h1></div><Page /></main>
  }
  return <main class="page more">
    <h1>More</h1>
    {needsBackup(app.settings.lastBackupAt, app.sets, Date.now()) && <section class="panel remind" aria-label="Backup reminder"><h2>Time for a backup</h2><p>You have logged {count(app.sets.filter(s => s.atMs > app.settings.lastBackupAt).length, 'set')} that are in no backup.</p><a class="btn main" href={href('more', 'backup')}>Back up now</a></section>}
    <ul class="menu">{Object.entries(PAGES).map(([name, [title, note]]) => <li><a class="btn" href={href('more', name)}><span><b>{title}</b><small class="soft">{note}</small></span><Icon name="next" /></a></li>)}</ul>
    <nav class="legal" aria-label="Legal">
      <Out href={TERMS}>YouTube Terms of Service</Out>
      <Out href={GOOGLE_PRIVACY}>Google Privacy Policy</Out>
    </nav>
  </main>
}
