import { work } from '@/lib/content';
import Section from './Section';
import Eyebrow from '@/components/ui/Eyebrow';
import Reveal from '@/components/ui/Reveal';
import GlassCard from '@/components/ui/GlassCard';
import ToolChip from '@/components/ui/ToolChip';
import WorkFilter from './WorkFilter';

export default function Work() {
  return (
    <Section id="work" alt>
      <Reveal><Eyebrow>{work.eyebrow}</Eyebrow></Reveal>
      <Reveal delay={0.05}>
        <h2 className="font-display text-h2 font-bold text-paper">{work.h2}</h2>
      </Reveal>
      <Reveal delay={0.1}>
        <p className="mt-6 max-w-prose text-body text-muted">{work.intro}</p>
      </Reveal>

      <Reveal delay={0.15}>
        <WorkFilter filters={work.filters} listId="work-cards" />
      </Reveal>

      <ul id="work-cards" className="mt-12 grid gap-5 lg:grid-cols-2">
          {work.cases.map((c) => (
            <li key={c.id} data-cats={c.cats.join('|')}>
              <GlassCard className="h-full">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="mono-label rounded-full border border-line px-3 py-1 text-current">
                    {c.cats[0]}
                  </span>
                  {c.period && <span className="mono-label text-muted">{c.period}</span>}
                </div>

                <h3 className="mt-5 font-display text-h3 font-medium text-paper">{c.title}</h3>
                {c.sector && <p className="mt-2 text-sm text-signal">{c.sector}</p>}

                {c.problem && (
                  <p className="mt-5 text-sm leading-relaxed text-muted">
                    <span className="mono-label mr-2 text-current">The problem</span>
                    {c.problem}
                  </p>
                )}
                <p className="mt-4 text-sm leading-relaxed text-muted">
                  <span className="mono-label mr-2 text-current">What I built</span>
                  {c.built}
                </p>

                <ul className="mt-6 flex flex-wrap gap-2">
                  {c.stack.map((s) => <li key={s}><ToolChip>{s}</ToolChip></li>)}
                </ul>
              </GlassCard>
            </li>
          ))}
      </ul>
    </Section>
  );
}
