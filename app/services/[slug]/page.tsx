import type { Metadata } from 'next';
import { Check } from 'lucide-react';
import { notFound } from 'next/navigation';
import { site, services, cta } from '@/lib/content';
import Section from '@/components/sections/Section';
import Eyebrow from '@/components/ui/Eyebrow';
import GlassCard from '@/components/ui/GlassCard';
import ToolChip from '@/components/ui/ToolChip';
import MagneticButton from '@/components/ui/MagneticButton';
import SiteNav from '@/components/layout/SiteNav';
import Footer from '@/components/layout/Footer';

const h2 = 'mt-20 font-display text-h3 font-bold text-paper';

export const dynamicParams = false;

export function generateStaticParams() {
  return services.items.map((s) => ({ slug: s.slug }));
}

function find(slug: string) {
  return services.items.find((s) => s.slug === slug);
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const s = find(params.slug);
  if (!s) return {};
  const url = `${site.domain}/services/${s.slug}/`;
  const title = `${s.seoTitle} | ${site.name}`;
  return {
    title,
    description: s.seoDescription,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, siteName: site.name, title, description: s.seoDescription, images: ['/og.png'], locale: 'en_GB' },
    twitter: { card: 'summary_large_image', title, description: s.seoDescription, images: ['/og.png'] },
  };
}

export default function ServicePage({ params }: { params: { slug: string } }) {
  const s = find(params.slug);
  if (!s) notFound();
  const url = `${site.domain}/services/${s.slug}/`;
  const related = s.related.map((slug) => find(slug)!);
  const t = services.page;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        '@id': `${url}#service`,
        name: s.title,
        serviceType: s.seoTitle,
        description: s.seoDescription,
        url,
        provider: { '@id': `${site.domain}/#person` },
        areaServed: ['GB', 'AU', 'US'],
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `${s.title}: what is included`,
          itemListElement: s.tags.map((tag) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: tag } })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${site.domain}/` },
          { '@type': 'ListItem', position: 2, name: 'Services', item: `${site.domain}/#services` },
          { '@type': 'ListItem', position: 3, name: s.title, item: url },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteNav />
      <main id="main">
        <Section id="service" className="!pt-28 sm:!pt-32">
          <nav aria-label="Breadcrumb" className="mono-label mb-10 text-muted">
            <a href="/" className="inline-block py-2 hover:text-paper">Home</a> / <a href="/#services" className="inline-block py-2 hover:text-paper">Services</a> / <span aria-current="page" className="text-paper">{s.title}</span>
          </nav>
          <Eyebrow>{`SERVICE ${s.n} / ${site.location.toUpperCase()}`}</Eyebrow>
          <h1 className="font-display text-h2 font-bold text-paper">{s.seoTitle}</h1>
          <p className="mt-6 max-w-prose text-body text-muted">{s.body}</p>
          <div className="mt-8"><MagneticButton href={site.booking} external>{cta.button}</MagneticButton></div>

          <h2 className={h2}>{t.signs}</h2>
          <ul className="mt-6 max-w-prose space-y-3">
            {s.signs.map((x) => (
              <li key={x} className="flex items-start gap-3 text-body text-muted">
                <Check size={17} className="mt-1.5 shrink-0 text-signal" aria-hidden />{x}
              </li>
            ))}
          </ul>

          <h2 className={h2}>{t.included}</h2>
          <ul className="mt-6 flex flex-wrap gap-2">
            {s.tags.map((x) => <li key={x}><ToolChip>{x}</ToolChip></li>)}
          </ul>

          <h2 className={h2}>{t.steps}</h2>
          <ol className="mt-6 grid gap-5 md:grid-cols-2">
            {s.steps.map((p, i) => (
              <li key={p.title}>
                <GlassCard className="h-full">
                  <p className="mono-label text-signal">{String(i + 1).padStart(2, '0')}</p>
                  <h3 className="mt-3 font-display text-h3 font-medium text-paper">{p.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{p.body}</p>
                </GlassCard>
              </li>
            ))}
          </ol>

          <h2 className={h2}>{t.proof}</h2>
          <p className="mt-6 max-w-prose text-body text-muted">{s.proof}</p>
          <p className="mt-2">
            <a href="/#work" className="mono-label inline-flex min-h-11 items-center text-current underline-offset-4 hover:underline">{t.proofLink}</a>
          </p>

          <h2 className={h2}>{t.questions}</h2>
          <dl className="mt-6 max-w-prose space-y-6">
            {s.questions.map((f) => (
              <div key={f.q}>
                <dt className="font-display font-medium text-paper">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted">{f.a}</dd>
              </div>
            ))}
          </dl>

          <h2 className={h2}>{t.related}</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((o) => (
              <li key={o.slug}>
                <a href={`/services/${o.slug}/`} className="block rounded-xl border border-white/10 px-4 py-3 text-sm text-muted hover:text-paper">{o.title}</a>
              </li>
            ))}
          </ul>

          <div className="mt-20 max-w-prose">
            <h2 className="font-display text-h3 font-bold text-paper">{cta.h2}</h2>
            <p className="mt-4 text-body text-muted">{cta.body}</p>
            <div className="mt-8"><MagneticButton href={site.booking} external>{cta.button}</MagneticButton></div>
          </div>
        </Section>
      </main>
      <Footer />
    </>
  );
}
