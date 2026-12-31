import { Component, type ComponentChildren, type ComponentType } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { go, href, useRoute } from './router.ts'
import { volumes } from './device/sound.ts'
import { applyUpdate, onUpdateReady } from './offline.ts'
import { nameOf } from './content.ts'
import { useApp } from './state.ts'
import { Icon, type IconName } from './ui/kit.tsx'

type Screen = ComponentType<{ id?: string }>
/** Every folder in screens/ with an index.tsx is a page named after the folder. It loads when first opened. */
const pages = import.meta.glob<{ default: Screen }>('./screens/*/index.tsx')
const has = (name: string) => `./screens/${name}/index.tsx` in pages
const TABS: [string, string, IconName][] = [['today', 'Today', 'home'], ['library', 'Library', 'book'], ['tree', 'Tree', 'tree'], ['progress', 'Progress', 'chart'], ['more', 'More', 'more']]
const PARENT: Record<string, string> = { exercise: 'library', builder: 'today', story: 'today' }
const TITLE: Record<string, string> = { today: 'Today', library: 'Library', tree: 'Skill Forge', progress: 'Progress', more: 'More', builder: 'Routine builder', session: 'Workout', onboarding: 'Welcome', story: 'Story' }
const loaded = new Map<string, Screen>()

/** One broken page must never take the tabs, the backup or the rest of the app with it. */
class Guard extends Component<{ children: ComponentChildren }, { error: string }> {
  override state = { error: '' }
  override componentDidCatch(e: unknown) { console.error(e); this.setState({ error: e instanceof Error ? e.message : String(e) }) }
  override render() {
    if (!this.state.error) return this.props.children
    return <main class="page crash"><h1>This page hit a problem</h1><p>Your training data is safe. Try again, or open another page.</p><p class="soft small">{this.state.error}</p><button class="btn main" onClick={() => this.setState({ error: '' })}>Try again</button><a class="btn" href={href('more', 'backup')}>Save a backup</a></main>
  }
}

export function App() {
  const [asked, id] = useRoute(), app = useApp()
  const newcomer = !app.settings.onboardedAt && has('onboarding') && asked !== 'session'
  const name = newcomer ? 'onboarding' : has(asked) ? asked : has('today') ? 'today' : 'exercise'
  const [, redraw] = useState(0), [failed, setFailed] = useState(false), Page = loaded.get(name)
  useEffect(() => {
    if (loaded.has(name)) return
    let on = true; setFailed(false)
    pages[`./screens/${name}/index.tsx`]!().then(m => { loaded.set(name, m.default); if (on) redraw(n => n + 1) }, () => { if (on) setFailed(true) })
    return () => { on = false }
  }, [name, failed])
  useEffect(() => { document.documentElement.dataset.theme = app.settings.theme }, [app.settings.theme])
  // Sound off means silence: the workout beeps, the music and the effects
  const { sound, music, effects } = app.settings
  useEffect(() => { volumes(sound ? { music, effects } : { music: 0, effects: 0 }) }, [sound, music, effects])
  const [update, setUpdate] = useState(false)
  useEffect(() => onUpdateReady(() => setUpdate(true)), [])
  const quiet = name === 'session' || name === 'onboarding' || (name === 'story' && !!id), tab = PARENT[name] ?? name
  useEffect(() => { document.body.classList.toggle('tabbed', !quiet) }, [quiet])
  // A new page gets its own title, and the reader's place moves to its heading. Not on the first page, and not when the page has already placed the focus itself.
  const first = useRef(true), ready = !!Page
  useEffect(() => {
    if (!ready) return
    if (name !== 'more') document.title = `${name === 'exercise' && id ? nameOf(id) : TITLE[name] ?? ''} · Blood Calisthenics`
    if (first.current) { first.current = false; return }
    const h = document.querySelector('h1'), at = document.activeElement
    if (h && (!at || at === document.body || !at.closest('main'))) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  }, [name, id, ready])
  return <>
    {app.problem && <div class="toast" role="alert">{app.problem}</div>}
    {update && !quiet && !app.live && <div class="update"><button class="btn main" onClick={applyUpdate}>New version ready. Update now</button></div>}
    {Page ? <Guard key={`${name}/${id ?? ''}`}><Page id={id} /></Guard> : failed ? <main class="page"><h1>This page did not load</h1><button class="btn main" onClick={() => setFailed(false)}>Try again</button></main> : <main class="page" aria-busy="true"><p class="soft">Loading</p></main>}
    {/* The exercise page has its own button, because nothing may float over the video there. */}
    {!quiet && app.live && name !== 'exercise' && <button class="btn main big resume" onClick={() => go('session')}>Return to your workout</button>}
    {!quiet && <nav class="tabs" aria-label="Main">{TABS.filter(t => has(t[0])).map(([n, label, icon]) => <a href={href(n)} aria-current={tab === n ? 'page' : undefined}><Icon name={icon} />{label}</a>)}</nav>}
  </>
}
