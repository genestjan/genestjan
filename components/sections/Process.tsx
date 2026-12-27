import { process } from '@/lib/content';
import Section from './Section';
import Eyebrow from '@/components/ui/Eyebrow';
import Reveal from '@/components/ui/Reveal';
import BridgePane from './BridgePane';

/** Four steps with the bridge going up beside them. */
export default function Process() {
  return (
    <Section id="process">
      <Reveal><Eyebrow>{process.eyebrow}</Eyebrow></Reveal>
      <Reveal delay={0.05}>
        <h2 className="font-display text-h2 font-bold text-paper">{process.h2}</h2>
      </Reveal>

      <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_minmax(0,470px)] lg:gap-16">
        <BridgePane listId="steps" steps={process.steps.map(({ n, title }) => ({ n, title }))} />

        <ol id="steps" className="lg:col-start-1 lg:row-start-1 space-y-12">
          {process.steps.map((s) => (
            <li key={s.n} className="step-row">
              <div className="grid gap-5 lg:grid-cols-[44px_1fr] lg:gap-7">
                <span className="step-num mono-label flex h-11 w-11 items-center justify-center rounded-full border">
                  {s.n}
                </span>
                <div>
                  <h3 className="font-display text-h3 font-medium text-paper">{s.title}</h3>
                  <p className="mt-3 max-w-prose text-body text-muted">{s.body}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
