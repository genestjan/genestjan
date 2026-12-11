import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { site, faq, services } from '@/lib/content';
import CursorGlow from '@/components/ui/CursorGlow';
import ScrollProgress from '@/components/layout/ScrollProgress';
import SmoothScroll from '@/components/layout/SmoothScroll';
import CinematicCursor from '@/components/ui/CinematicCursor';
import SoundBoot from '@/components/ui/SoundBoot';
import { HOMEPAGE_VISIBLE } from '@/lib/visibility';

// Fonts ship with the site (no download from Google at build time, which kept failing in CI).
const display = localFont({
  src: '../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  weight: '300 700', variable: '--font-display', display: 'swap', preload: true,
});
const body = localFont({
  src: '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900', variable: '--font-body', display: 'swap',
});
const mono = localFont({
  src: '../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  weight: '100 800', variable: '--font-mono', display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(site.domain),
  title: site.title,
  description: site.description,
  keywords: site.keywords,
  authors: [{ name: site.name }],
  alternates: { canonical: site.domain },
  robots: HOMEPAGE_VISIBLE ? { index: true, follow: true } : { index: false, follow: false, nocache: true },
  openGraph: {
    type: 'website',
    url: site.domain,
    siteName: site.name,
    title: site.title,
    description: site.description,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: site.title }],
    locale: 'en_GB',
  },
  twitter: {
    card: 'summary_large_image',
    title: site.title,
    description: site.description,
    images: ['/og.png'],
  },
  icons: { icon: '/logo-512.png', apple: '/logo-512.png' },
};

export const viewport = { themeColor: '#06080D' };

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': `${site.domain}/#person`,
      name: site.name,
      alternateName: 'Jan Ramirez',
      url: site.domain,
      image: `${site.domain}/jan.webp`,
      email: site.email,
      jobTitle: 'Digital Marketing Operator',
      description: site.description,
      knowsLanguage: ['English', 'Filipino', 'Cebuano'],
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'General Santos City',
        addressCountry: 'PH',
      },
      sameAs: [site.linkedin],
      knowsAbout: site.keywords,
    },
    {
      '@type': 'ProfessionalService',
      '@id': `${site.domain}/#service`,
      name: `${site.name}, Digital Marketing`,
      url: site.domain,
      image: `${site.domain}/logo-512.png`,
      email: site.email,
      founder: { '@id': `${site.domain}/#person` },
      priceRange: '$$',
      areaServed: 'Worldwide',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'General Santos City',
        addressCountry: 'PH',
      },
      description: site.description,
      knowsLanguage: ['English', 'Filipino', 'Cebuano'],
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Services',
        itemListElement: services.items.map((s) => ({
          '@type': 'Offer',
          itemOffered: { '@id': `${site.domain}/services/${s.slug}/#service` },
        })),
      },
    },
    {
      // The page renders these questions visibly; the schema mirrors them so
      // they are eligible for FAQ rich results.
      '@type': 'FAQPage',
      '@id': `${site.domain}/#faq`,
      mainEntity: faq.items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
    {
      '@type': 'WebSite',
      '@id': `${site.domain}/#website`,
      url: site.domain,
      name: site.name,
      publisher: { '@id': `${site.domain}/#person` },
      inLanguage: 'en-GB',
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>
        {/* Scroll reveals are JS-driven per BRIEF 6.6, which serialises to
            inline opacity:0. Without this the page below the hero is blank
            when scripts fail or are blocked. The intro is server-rendered
            opaque so it paints before the site does, so it has to come out
            the same way. */}
        <noscript>
          <style>{`[style*="opacity:0"]{opacity:1!important;transform:none!important}.intro{display:none!important}`}</style>
        </noscript>
      </head>
      <body className="grain vignette">
        {HOMEPAGE_VISIBLE ? (
          <>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <a href="#main" className="skip-link">Skip to content</a>
            <SoundBoot />
            <SmoothScroll />
            <ScrollProgress />
            <CursorGlow />
            <CinematicCursor />
            {children}
          </>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
