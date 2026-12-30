import { render } from 'preact'
import { useState } from 'preact/hooks'
import './ui/skins.css'
import './ui/theme.css'
import './ui/fonts.css'
import './video/player.css'
import './screens/session/session.css'
import { App } from './app.tsx'
import { boot } from './state.ts'
import { readAll } from './storage/db.ts'
import { registerOffline } from './offline.ts'

const root = document.getElementById('app')!

async function downloadSaved() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'calisthenics', schemaVersion: 1, exportedAt: Date.now(), data: await readAll() })], { type: 'application/json' }))
  a.download = 'calisthenics-backup.json'; a.click()
}
/** The app could not start. Offer the saved data directly, without needing the engine. */
function Broken({ storage }: { storage: boolean }) {
  const [problem, setProblem] = useState('')
  return <main class="page"><h1>The app could not start</h1>
    <p>{storage ? 'Your phone will not let the app open its saved data. In a private browsing window, open the app in a normal window instead. If the phone is full, free some space. Then reload.'
      : 'Check your connection, then reload. Your saved workouts are still on this phone.'}</p>
    <button class="btn main" onClick={() => location.reload()}>Reload</button>
    <button class="btn" onClick={() => { setProblem(''); downloadSaved().catch(err => { console.error(err); setProblem('No backup was saved, as your saved data would not open. Do not clear this website\'s data. Try again in a normal window, with some space free.') }) }}>Save my backup</button>
    {problem && <p role="alert">{problem}</p>}
  </main>
}
/** Storage is asked first: a refusal there is not a connection problem. */
async function broken(err: unknown) {
  console.error(err)
  const storage = await readAll().then(() => false, () => true)
  render(<Broken storage={storage} />, root)
}
boot().then(() => { render(<App />, root) }, broken)
registerOffline()
