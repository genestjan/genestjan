import { render } from 'preact'
import './ui/theme.css'
import './ui/fonts.css'
import './video/player.css'
import './screens/session/session.css'
import { App } from './app.tsx'
import { boot, state } from './state.ts'
import { readAll } from './storage/db.ts'
import { applyUpdate, onUpdateReady, registerOffline } from './offline.ts'

const root = document.getElementById('app')!
const theme = () => { document.documentElement.dataset.theme = state.settings.theme }

/** The engine could not start. Offer the saved data directly, without needing the engine. */
function broken(err: unknown) {
  console.error(err)
  render(<main class="page"><h1>The app could not start</h1><p>Check your connection, then reload. Your saved workouts are still on this phone.</p><button class="btn main" onClick={() => location.reload()}>Reload</button>
    <button class="btn" onClick={async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'calisthenics', schemaVersion: 1, exportedAt: Date.now(), data: await readAll() })], { type: 'application/json' })); a.download = 'calisthenics-backup.json'; a.click() }}>Save my backup</button></main>, root)
}
boot().then(() => { theme(); render(<App />, root) }, broken)

registerOffline()
// Offers the new version; the page reloads only when this is tapped.
onUpdateReady(() => {
  if (document.getElementById('update')) return
  const b = document.createElement('button')
  b.id = 'update'; b.className = 'btn main toast'; b.textContent = 'New version ready. Update now'; b.onclick = applyUpdate
  document.body.append(b)
})
