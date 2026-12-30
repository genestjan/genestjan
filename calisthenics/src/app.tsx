import type { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { go, href, useRoute } from './router.ts'
import { applyUpdate, onUpdateReady } from './offline.ts'
import { useApp } from './state.ts'
import { Icon, type IconName } from './ui/kit.tsx'

type Screen = ComponentType<{ id?: string }>
/** Every folder in screens/ with an index.tsx is a page named after the folder. It loads when first opened. */
const pages = import.meta.glob<{ default: Screen }>('./screens/*/index.tsx')
const has = (name: string) => `./screens/${name}/index.tsx` in pages
const TABS: [string, string, IconName][] = [['today', 'Today', 'home'], ['library', 'Library', 'book'], ['tree', 'Tree', 'tree'], ['progress', 'Progress', 'chart'], ['more', 'More', 'more']]
const PARENT: Record<string, string> = { exercise: 'library', builder: 'today' }
const loaded = new Map<string, Screen>()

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
  const [update, setUpdate] = useState(false)
  useEffect(() => onUpdateReady(() => setUpdate(true)), [])
  const quiet = name === 'session' || name === 'onboarding', tab = PARENT[name] ?? name
  useEffect(() => { document.body.classList.toggle('tabbed', !quiet) }, [quiet])
  return <>
    {app.problem && <div class="toast" role="alert">{app.problem}</div>}
    {update && !quiet && !app.live && <div class="update"><button class="btn main" onClick={applyUpdate}>New version ready. Update now</button></div>}
    {Page ? <Page key={`${name}/${id ?? ''}`} id={id} /> : failed ? <main class="page"><h1>This page did not load</h1><button class="btn main" onClick={() => setFailed(false)}>Try again</button></main> : <main class="page" aria-busy="true"><p class="soft">Loading</p></main>}
    {/* The exercise page has its own button, because nothing may float over the video there. */}
    {!quiet && app.live && name !== 'exercise' && <button class="btn main big resume" onClick={() => go('session')}>Return to your workout</button>}
    {!quiet && <nav class="tabs" aria-label="Main">{TABS.filter(t => has(t[0])).map(([n, label, icon]) => <a href={href(n)} aria-current={tab === n ? 'page' : undefined}><Icon name={icon} />{label}</a>)}</nav>}
  </>
}
