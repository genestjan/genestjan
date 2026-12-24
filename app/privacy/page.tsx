import type { Metadata } from 'next';
import { privacy, site } from '@/lib/content';
import Section from '@/components/sections/Section';
import Eyebrow from '@/components/ui/Eyebrow';
import SiteNav from '@/components/layout/SiteNav';
import Footer from '@/components/layout/Footer';

const url = `${site.domain}/privacy/`;
const title = `${privacy.title} | ${site.name}`;

export const metadata: Metadata = {
  title,
  description: privacy.description,
  alternates: { canonical: url },
  openGraph: { type: 'website', url, siteName: site.name, title, description: privacy.description, images: ['/og.png'], locale: 'en_GB' },
  twitter: { card: 'summary_large_image', title, description: privacy.description, images: ['/og.png'] },
};

export default function PrivacyPage() {
  const form = site.formKey ? privacy.formByWeb3Forms : privacy.formByEmailApp;
  return (
    <>
      <SiteNav />
      <main id="main">
        <Section id="privacy" className="!pt-32">
          <Eyebrow>{privacy.eyebrow}</Eyebrow>
          <h1 className="font-display text-h2 font-bold text-paper">{privacy.title}</h1>
          <p className="mt-6 max-w-prose text-body text-paper">{privacy.intro}</p>
          {privacy.sections.map((s) => (
            <div key={s.h2} className="mt-14 max-w-prose">
              <h2 className="font-display text-h3 font-bold text-paper">{s.h2}</h2>
              {s.body.map((p) => (
                <p key={p} className="mt-4 text-body text-muted">{p === '{form}' ? form : p}</p>
              ))}
            </div>
          ))}
          <p className="mt-14">
            <a href={`mailto:${site.email}`} className="inline-flex min-h-11 items-center break-all text-body text-paper underline underline-offset-4 hover:text-signal">
              {site.email}
            </a>
          </p>
        </Section>
      </main>
      <Footer />
    </>
  );
}
