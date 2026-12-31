/** What happens after the last set: if the Keeper's health is really gone it goes to its knees, its scene is read, and its gift is put on. Then the numbers. */
import { useEffect, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { music, sfx } from '../../device/sound.ts'
import { dayOf, keepFreed, setSettings, state } from '../../state.ts'
import { KEEPERS, cardOf, foeNow, sceneOf } from '../../story.ts'
import { Plate, Reader } from '../../ui/Reader.tsx'
import { Stage } from '../../ui/Stage.tsx'

export function Ending({ children }: { children: ComponentChildren }) {
  const [fell] = useState(() => { const f = foeNow(); if (f?.fallen) return f.keeper; const { freed, relic } = state.settings; return freed.at(-1) === dayOf() && !relic ? KEEPERS[freed.length - 1] ?? null : null })
  const scene = fell?.end ? sceneOf(fell.end) : undefined, last = fell ? cardOf(fell.id, 'last') : undefined, [step, setStep] = useState<'last' | 'fall' | 'scene' | 'done'>(!fell ? 'done' : last ? 'last' : 'fall'), [down, setDown] = useState(false)
  useEffect(() => { void keepFreed() }, [])
  useEffect(() => { if (step !== 'last') return; sfx('heavy'); const t = setTimeout(() => setStep('fall'), 3200); return () => clearTimeout(t) }, [step])
  useEffect(() => { if (step !== 'fall') return; music(null, { fade: 1 }); const a = setTimeout(() => sfx('fall'), 1700), b = setTimeout(() => { setDown(true); sfx('lift') }, 3400); return () => { clearTimeout(a); clearTimeout(b) } }, [step])
  if (!fell || step === 'done') return <>{children}</>
  const wear = () => { void setSettings({ relic: fell.gift ?? '' }); sfx('gift'); scrollTo(0, 0); setStep('done') }
  if (step === 'last' && last) return <main class="page dark-page last-blow in" onClick={() => setStep('fall')}><Plate p={last} eager /><button class="btn" onClick={() => setStep('fall')}>Next</button></main>
  if (step === 'scene' && scene) return <Reader scene={scene} look={state.settings.look} gifts={fell.gift ? [fell.gift] : []}><button class="btn main big" onClick={wear}>Put them on</button></Reader>
  return <main class="page dark-page fallen">
    {state.settings.look && <Stage class="fills" look={state.settings.look} keeper={fell.id} frame={(s, dt) => s.duel.frame({ act: 'still', move: '', into: 0, tempo: null, left: 0, foe: true }, dt)} onOpen={s => { void s.duel.play('fall').then(() => s.duel.play('fallen')) }} />}
    <div class="under-it"><h1>{fell.name} is on its knees</h1><p>{down ? 'It has stopped fighting. It wants to say something.' : 'You did that. Every rep of it was real.'}</p>
      <button class="btn main big" autofocus onClick={() => (scene ? setStep('scene') : wear())}>Go to it</button></div>
  </main>
}
