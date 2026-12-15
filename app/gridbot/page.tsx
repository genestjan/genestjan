import type { Metadata } from 'next';
import { site, gridbot } from '@/lib/content';
import Section from '@/components/sections/Section';
import Eyebrow from '@/components/ui/Eyebrow';
import SubHeader from '@/components/layout/SubHeader';
import HeroStats from '@/components/gridbot/HeroStats';
import ForecastChart from '@/components/gridbot/ForecastChart';
import ForecastCalendar from '@/components/gridbot/ForecastCalendar';
import AudienceChart from '@/components/gridbot/AudienceChart';
import DayLog from '@/components/gridbot/DayLog';
import Stages from '@/components/gridbot/Stages';
import { Signs, Routine } from '@/components/gridbot/Signs';
import Comparison from '@/components/gridbot/Comparison';

const m = gridbot.meta;
const url = `${site.domain}${m.path}`;
const title = `${m.title} | ${site.name}`;

export const metadata: Metadata = {
  title,
  description: m.description,
  alternates: { canonical: m.path },
  openGraph: { type: 'article', url, siteName: site.name, title, description: m.description, images: ['/og.png'], locale: 'en_GB' },
  twitter: { card: 'summary_large_image', title, description: m.description, images: ['/og.png'] },
};

const h2 = 'font-display text-h3 font-bold text-paper';
const intro = 'mt-4 max-w-prose text-body text-muted';

export default function GridbotPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: m.title,
        description: m.description,
        url,
        datePublished: m.published,
        dateModified: m.modified,
        inLanguage: 'en-GB',
        author: { '@id': `${site.domain}/#person` },
        publisher: { '@id': `${site.domain}/#person` },
        mainEntityOfPage: url,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: gridbot.breadcrumb.home, item: site.domain },
          { '@type': 'ListItem', position: 2, name: gridbot.breadcrumb.here, item: url },
        ],
      },
    ],
  };
  const hero = gridbot.hero;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SubHeader />
      <main id="main">
        <Section id="gridbot" className="!pt-10 !pb-16 sm:!pb-20">
          <nav aria-label="Breadcrumb" className="mono-label mb-10 text-muted">
            <a href="/" className="hover:text-paper">{gridbot.breadcrumb.home}</a> / <span className="text-paper">{gridbot.breadcrumb.here}</span>
          </nav>
          <Eyebrow>{hero.eyebrow}</Eyebrow>
          <h1 className="max-w-4xl font-display text-h2 font-bold text-paper">{hero.h1}</h1>
          <p className="mt-6 max-w-prose text-body text-muted">{hero.lede}</p>
          <HeroStats />
          <div className="mt-10"><ForecastChart /></div>
          <p className="mt-4 max-w-prose text-sm text-muted">{hero.chartNote}</p>
        </Section>

        <Section id="calendar" alt className="!py-16 sm:!py-20">
          <h2 className={h2}>{gridbot.calendar.h2}</h2>
          <p className={intro}>{gridbot.calendar.intro}</p>
          <div className="mt-8"><ForecastCalendar /></div>
        </Section>

        <Section id="log" className="!py-16 sm:!py-20">
          <h2 className={h2}>{gridbot.logSection.h2}</h2>
          <p className={intro}>{gridbot.logSection.intro}</p>
          <AudienceChart />
          <DayLog />
          <p className="mt-6 max-w-prose text-sm text-muted">{gridbot.postsNote}</p>
        </Section>

        <Section id="now" alt className="!py-16 sm:!py-20">
          <h2 className={h2}>{gridbot.now.h2}</h2>
          <Stages />
          <p className="mt-6 max-w-prose text-body text-muted">{gridbot.now.note}</p>
          <h2 className={`${h2} mt-16`}>{gridbot.now.signsH}</h2>
          <p className={intro}>{gridbot.now.signsIntro}</p>
          <Signs />
          <h2 className={`${h2} mt-16`}>{gridbot.now.routineH}</h2>
          <p className={intro}>{gridbot.now.routineIntro}</p>
          <Routine />
        </Section>

        <Section id="compare" className="!py-16 sm:!py-20">
          <h2 className={h2}>{gridbot.compare.h2}</h2>
          <p className={intro}>{gridbot.compare.intro}</p>
          <Comparison />
          <p className="mt-8 max-w-prose text-sm text-muted">{gridbot.compare.note}</p>
        </Section>

        <Section id="method" alt className="!py-16 sm:!py-20">
          <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
            <div>
              <h2 className={h2}>{gridbot.method.h2}</h2>
              <ul className="mt-6 space-y-4">
                {gridbot.method.bullets.map(([lead, text]) => (
                  <li key={lead} className="max-w-prose text-sm leading-relaxed text-muted">
                    <strong className="font-medium text-paper">{lead}</strong> {text}
                  </li>
                ))}
              </ul>
            </div>
            <div className="self-start rounded-2xl border border-signal/40 bg-ink-2/70 p-6">
              <h2 className={h2}>{gridbot.method.helpH}</h2>
              <ul className="mt-6 space-y-4">
                {gridbot.method.help.map((t) => (
                  <li key={t} className="flex gap-3 text-sm leading-relaxed text-paper/90">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                    <span>{t}</span>
                  </li>
                ))}
                <li className="flex gap-3 text-sm leading-relaxed text-paper/90">
                  <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                  <span>
                    {gridbot.method.report.before}
                    <a href={`mailto:${gridbot.method.report.email}`} className="text-current underline underline-offset-2 hover:text-paper">{gridbot.method.report.email}</a>
                    {gridbot.method.report.after}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </Section>

        <Section id="sources" className="!py-16 sm:!py-20">
          <h2 className={h2}>{gridbot.sourcesH}</h2>
          <ul className="mt-6 grid gap-x-10 gap-y-2 text-sm md:grid-cols-2">
            {gridbot.sources.map((s) => (
              <li key={s.title} className="leading-relaxed">
                {s.href ? (
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className="break-words text-muted underline decoration-white/20 underline-offset-2 hover:text-paper">{s.title}</a>
                ) : (
                  <span className="text-muted">{gridbot.telegramSource}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-10 max-w-prose text-xs leading-relaxed text-muted">{gridbot.disclaimer}</p>
        </Section>
      </main>
    </>
  );
}
