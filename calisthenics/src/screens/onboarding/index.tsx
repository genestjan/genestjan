import { useEffect, useRef, useState } from 'preact/hooks'
import type { Look } from '../../contract.ts'
import { nameOf, node } from '../../content.ts'
import { buzz, unlockSound } from '../../device/index.ts'
import { music, sfx } from '../../device/sound.ts'
import { LOOK } from '../../look.ts'
import { GAME, LINE } from '../../name.ts'
import { go } from '../../router.ts'
import { logSet, setSettings, state, useApp } from '../../state.ts'
import { OPENING, PUSHES, sceneOf } from '../../story.ts'
import { Icon, Sheet } from '../../ui/kit.tsx'
import { Maker } from '../../ui/Maker.tsx'
import { Reader } from '../../ui/Reader.tsx'
import { Stage } from '../../ui/Stage.tsx'
import { Restore } from '../more/Restore.tsx'
import { Out, PrivacyText, SafetyText, TERMS } from '../more/text.tsx'
import { BaselineFields, noAnswers, placement, saveSetup, unanswered } from './setup.tsx'
import './onboarding.css'

type Step = 'begin' | 'origins' | 'read' | 'floor' | 'push' | 'awake' | 'title' | 'look' | 'safety' | 'ability'
/** The three pages after the title, which can be walked back and forth. */
const FORM = { look: 'Who are you?', safety: 'Safety', ability: 'What you can do now' } as const, FORMS = ['look', 'safety', 'ability'] as const
const HOW: Record<string, string> = { 'push-up': 'On your hands and toes', 'knee-push-up': 'On your hands and knees', 'wall-push-up': 'Standing, hands on a wall. The easiest' }
const didOne = () => state.sets.some(s => s.sessionId === OPENING)
/** Closing the app in the middle comes back to the same place. */
const from = (): Step => { const s = state.settings; return s.scenesRead > 0 ? (s.look ? 'safety' : 'look') : didOne() ? 'title' : 'begin' }

/** First launch. The story comes first and the forms second: one real push-up, a character, then the safety note and three questions. */
export default function Onboarding() {
  const app = useApp()
  const [step, setStep] = useState<Step>(from), [push, setPush] = useState<string>('knee-push-up'), [look, setLook] = useState<Look>(app.settings.look ?? LOOK)
  const [accepted, setAccepted] = useState(0), [answers, setAnswers] = useState(noAnswers), [error, setError] = useState(''), [privacy, setPrivacy] = useState(false), [restored, setRestored] = useState(false), [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  /** A new page always takes the keyboard and the screen reader with it, also where the page is a story or one big button. */
  useEffect(() => { (heading.current ?? document.querySelector<HTMLElement>('main h1[tabindex], main .anywhere, main button'))?.focus({ preventScroll: true }); scrollTo(0, 0) }, [step])
  const to = (s: Step) => { setError(''); setStep(s) }
  const links = <p class="small soft links"><button type="button" class="btn plain" onClick={() => setPrivacy(true)}>Privacy</button><span><Out href={TERMS}>YouTube Terms of Service</Out></span></p>
  const sheet = privacy && <Sheet title="Privacy" onClose={() => setPrivacy(false)}><PrivacyText /></Sheet>

  if (step === 'begin') return <main class="page dark-page begin">
    <div class="star" aria-hidden="true" />
    <h1 ref={heading} tabIndex={-1}>The sky fell seven years ago. It never went back up.</h1>
    <button class="btn main big" onClick={() => { unlockSound(); to(sceneOf('origins') ? 'origins' : 'read') }}>Begin</button>
    <p class="soft small">Best with sound. You need no equipment, only your body, a floor and a wall.</p>
    <button class="btn" aria-pressed={!app.settings.sound} onClick={() => void setSettings({ sound: !app.settings.sound })}><Icon name={app.settings.sound ? 'sound' : 'mute'} />{app.settings.sound ? 'Sound is on' : 'Sound is off'}</button>
    <details><summary>Used the app before?</summary><Restore onDone={() => setRestored(true)} />{restored && <p role="status">Your data is back. Carry on to finish setting up.</p>}</details>
    {links}{sheet}
  </main>

  if (step === 'origins') return <Reader key="origins" scene={sceneOf('origins')!} look={null} skipTo="Skip to today" onSkip={() => to('read')}><p>Seven years later.</p><button class="btn main big" onClick={() => to('read')}>Next: Get up</button></Reader>
  if (step === 'read') return <Reader key="read" scene={sceneOf('prologue')!} look={null} skipTo="Skip to the push-up" onSkip={() => to('floor')}><button class="btn main big" onClick={() => { unlockSound(); to('floor') }}>Get up</button></Reader>

  if (step === 'floor') return <main class="page dark-page floor">
    <h1 ref={heading} tabIndex={-1}>One <span class="whole">push-up.</span> A real one.</h1>
    <p><b>Stop if anything hurts.</b> Skip this if you are ill, hurt, pregnant or not sure. Check that the floor does not slip and the wall is solid.</p>
    <fieldset class="ways"><legend>Pick your way up</legend>{PUSHES.map(id => <label class="pick way"><input type="radio" name="push" value={id} checked={push === id} onChange={() => setPush(id)} /><span><b>{nameOf(id)}</b><small class="soft">{HOW[id]}</small></span></label>)}</fieldset>
    <button class="btn main big" onClick={() => { unlockSound(); to('push') }}>I am down and ready</button>
    <button class="btn" onClick={() => { unlockSound(); void setSettings({ scenesRead: 1 }); to('title') }}>Skip the push-up</button>
  </main>

  if (step === 'push') return <First id={push} onDone={() => to(sceneOf('awake') ? 'awake' : 'title')} onBack={() => to('floor')} />
  // only after a real push-up: these pictures say that it was done
  if (step === 'awake') return <Reader key="awake" scene={sceneOf('awake')!} look={null} onSkip={() => to('title')}><button class="btn main big" onClick={() => to('title')}>Stand up</button></Reader>
  if (step === 'title') return <Title did={didOne()} onNext={() => to('look')} />

  const n = FORMS.indexOf(step), last = n === FORMS.length - 1
  const next = async () => {
    if (step === 'look') { if (await setSettings({ look })) to('safety'); return }
    if (step === 'safety') { if (!accepted) return setError('Tick the box to say you have read the safety note.'); to('ability'); return }
    const missing = unanswered(answers); if (missing.length) return setError(`Give a number or tick "I don't know" for: ${missing.join(', ')}.`)
    if (busy) return
    setBusy(true); const ok = await saveSetup({ safetyAcceptedAt: accepted, onboardedAt: Date.now(), scenesRead: Math.max(1, state.settings.scenesRead) }, placement(answers).mastered); setBusy(false)
    if (ok) go('story', 'stairs')
  }
  return <main class="page onboard">
    <div class="steps"><p class="soft small">Step {n + 1} of {FORMS.length}</p><progress max={FORMS.length} value={n + 1} aria-label={`Step ${n + 1} of ${FORMS.length}`} /><h1 ref={heading} tabIndex={-1}>{FORM[step]}</h1></div>
    <form noValidate onSubmit={e => { e.preventDefault(); void next() }}>
      {step === 'look' && <Maker value={look} onChange={setLook} />}
      {step === 'safety' && <><section class="panel"><SafetyText /></section>
        <label class="tickbox accept"><input type="checkbox" checked={accepted > 0} onChange={e => { setAccepted(e.currentTarget.checked ? Date.now() : 0); setError('') }} /><span>I have read this and I accept it</span></label></>}
      {step === 'ability' && <><p class="soft">An honest guess is enough. This only sets where you begin.</p><BaselineFields value={answers} onChange={setAnswers} /></>}
      {error && <p class="form-error" role="alert">{error}</p>}
      <div class="nav">{n > 0 ? <button type="button" class="btn" onClick={() => to(FORMS[n - 1]!)}><Icon name="back" />Back</button> : <span />}<button type="submit" class="btn main" disabled={busy}>{step === 'look' ? 'This is me' : last ? 'Go down the stairs' : 'Next'}</button></div>
    </form>
    {step === 'safety' && <>{links}{sheet}</>}
  </main>
}

/** The first rep of the game. The whole screen is the button, because the player is on the floor. */
function First({ id, onDone, onBack }: { id: string; onDone(): void; onBack(): void }) {
  const [up, setUp] = useState(false), at = useRef(-1), saving = useRef(false)
  useEffect(() => { music('prologue', { layers: 1, fade: 2 }); return () => music(null, { fade: 2 }) }, [])
  const rise = async () => {
    unlockSound(); if (saving.current) return; saving.current = true
    if (!await logSet({ sessionId: OPENING, exerciseId: id, measure: node(id)!.measure, value: 1, side: 'Both', tempo: null, load: { kind: 'None', amount: 0 }, rpe: 0, form: 'Clean', note: '' })) { saving.current = false; return }
    at.current = 0; setUp(true); sfx('lift'); if (state.settings.haptics) buzz([40, 60, 200]); setTimeout(onDone, 1900)
  }
  return <main class="page dark-page push">
    <Stage class="fills" look={null} frame={(s, dt) => { if (at.current >= 0) at.current += dt; s.duel.first(dt, id, at.current) }} />
    <button class="anywhere" onClick={() => void rise()}><b>{up ? 'Get up' : 'Down. Then up.'}</b><span>{up ? '' : 'Tap anywhere when you are back up'}</span></button>
    {!up && <button class="btn back" onClick={onBack}><Icon name="back" />Back</button>}
  </main>
}
function Title({ did, onNext }: { did: boolean; onNext(): void }) {
  useEffect(() => { if (did) sfx('one'); void setSettings({ scenesRead: Math.max(1, state.settings.scenesRead) }) }, [])
  return <main class="page title-page">
    <p class="one">{did ? '...One.' : 'Get up when you are ready.'}</p>
    <h1 tabIndex={-1}>{GAME}</h1><p class="line">{LINE}</p>
    <button class="btn main big" onClick={() => { unlockSound(); onNext() }}>Next</button>
  </main>
}
