import { render } from 'preact'
import './ui/theme.css'
import './ui/fonts.css'
import './video/player.css'
import './screens/session/session.css'
import { App } from './app.tsx'
import { boot } from './state.ts'
import { readAll } from './storage/db.ts'
import { registerOffline } from './offline.ts'

const root = document.getElementById('app')!

/** The engine could not start. Offer the saved data directly, without needing the engine. */
function broken(err: unknown) {
  console.error(err)
  render(<main class="page"><h1>The app could not start</h1><p>Check your connection, then reload. Your saved workouts are still on this phone.</p><button class="btn main" onClick={() => location.reload()}>Reload</button>
    <button class="btn" onClick={async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'calisthenics', schemaVersion: 1, exportedAt: Date.now(), data: await readAll() })], { type: 'application/json' })); a.download = 'calisthenics-backup.json'; a.click() }}>Save my backup</button></main>, root)
}
boot().then(() => { render(<App />, root) }, broken)
registerOffline()
