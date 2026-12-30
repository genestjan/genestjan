import { useEffect, useRef, useState } from 'preact/hooks'
import type { Settings } from '../../contract.ts'
import { unlockSound } from '../../device/index.ts'
import { go } from '../../router.ts'
import { state, useApp } from '../../state.ts'
import { Lockup } from '../../ui/Brand.tsx'
import { Icon, Sheet } from '../../ui/kit.tsx'
import { Restore } from '../more/Restore.tsx'
import { Out, PrivacyText, SafetyText, TERMS } from '../more/text.tsx'
import { BaselineFields, GearChoice, Preferences, Result, Starts, noAnswers, placement, saveSetup, unanswered } from './setup.tsx'
import './onboarding.css'

const STEPS = ['Safety', 'Your equipment', 'What you can do now', 'How the app behaves', 'Your starting point']

/** First launch. Nothing is saved until the last step, so going back is always safe. */
export default function Onboarding() {
  const app = useApp()
  const [step, setStep] = useState(0), [accepted, setAccepted] = useState(0), [prefs, setPrefs] = useState<Settings>(app.settings), [answers, setAnswers] = useState(noAnswers)
  const [error, setError] = useState(''), [privacy, setPrivacy] = useState(false), [restored, setRestored] = useState(false), [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus(); scrollTo(0, 0) }, [step])
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme }, [prefs.theme])

  if (step === 0) return <main class="page opening" onClick={() => setStep(1)}>
    <h1 class="vh">Welcome to Blood Calisthenics</h1>
    <Lockup />
    <button class="btn main big" autofocus>Get started</button>
  </main>

  const last = STEPS.length
  const next = () => {
    if (step === 1 && !accepted) return setError('Tick the box to say you have read the safety note.')
    const missing = step === 3 ? unanswered(answers, prefs.equipment) : []
    if (missing.length) return setError(`Give a number or tick "I don't know" for: ${missing.join(', ')}.`)
    setError(''); unlockSound(); setStep(step + 1)
  }
  const place = step === last ? placement(answers, prefs.equipment) : null
  /** `to` opens an exercise once everything is saved. */
  const finish = async (to?: string) => {
    if (busy || !place) return
    setBusy(true)
    const { theme, units, sound, haptics, equipment } = prefs
    const ok = await saveSetup({ theme, units, sound, haptics, equipment, safetyAcceptedAt: accepted, onboardedAt: Date.now() }, place.mastered)
    setBusy(false)
    if (ok) go(to ? 'exercise' : '', to)
  }
  return <main class="page onboard">
    <div class="steps">
      <p class="soft small">Step {step} of {last}</p>
      <progress max={last} value={step} aria-label={`Step ${step} of ${last}`} />
      <h1 ref={heading} tabIndex={-1}>{STEPS[step - 1]}</h1>
    </div>
    <form noValidate onSubmit={e => { e.preventDefault(); if (step === last) void finish(); else next() }}>
      {step === 1 && <>
        <section class="panel"><SafetyText /></section>
        <label class="tickbox accept"><input type="checkbox" checked={accepted > 0} onChange={e => { setAccepted(e.currentTarget.checked ? Date.now() : 0); setError('') }} /><span>I have read this and I accept it</span></label>
      </>}
      {step === 2 && <><p class="soft">We only suggest what you can do with what you have. The floor and a wall are always counted.</p><GearChoice value={prefs.equipment} onChange={equipment => setPrefs({ ...prefs, equipment })} /></>}
      {step === 3 && <><p class="soft">An honest guess is enough. This only sets where you begin.</p><BaselineFields value={answers} equipment={prefs.equipment} onChange={setAnswers} /></>}
      {step === 4 && <Preferences value={prefs} onChange={p => setPrefs({ ...prefs, ...p })} />}
      {place && <><Starts starts={place.starts} onOpen={id => void finish(id)} /><Result equipment={prefs.equipment} mastered={place.mastered} /></>}
      {error && <p class="form-error" role="alert">{error}</p>}
      <div class="nav">
        <button type="button" class="btn" onClick={() => { setError(''); setStep(step - 1) }}><Icon name="back" />Back</button>
        <button type="submit" class="btn main" disabled={busy}>{step === last ? 'Start training' : 'Next'}</button>
      </div>
    </form>
    {step === 1 && <section class="panel">
      <h2>Used the app before?</h2>
      <Restore onDone={() => { setRestored(true); setPrefs(state.settings) }} />
      {restored && <p role="status">Your data is back. Carry on to finish setting up.</p>}
    </section>}
    <p class="small soft links"><button type="button" class="btn plain" onClick={() => setPrivacy(true)}>Privacy</button><span><Out href={TERMS}>YouTube Terms of Service</Out></span></p>
    {privacy && <Sheet title="Privacy" onClose={() => setPrivacy(false)}><PrivacyText /></Sheet>}
  </main>
}
