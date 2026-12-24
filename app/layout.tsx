import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { site, services } from '@/lib/content';
import CursorGlow from '@/components/ui/CursorGlow';
import ScrollProgress from '@/components/layout/ScrollProgress';
import SmoothScroll from '@/components/layout/SmoothScroll';
import CinematicCursor from '@/components/ui/CinematicCursor';
import Effects from '@/components/ui/Effects';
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
  authors: [{ name: site.name, url: site.domain }],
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
  icons: {
    icon: { url: '/icon-48.png', type: 'image/png', sizes: '48x48' },
    apple: '/apple-touch-icon.png',
  },
};

export const viewport = { themeColor: '#06080D' };

// Who and what, on every page. What I sell is described on the home page and
// the service pages, which point back at the person here.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': `${site.domain}/#person`,
      name: site.name,
      alternateName: 'Jan Ramirez',
      url: `${site.domain}/`,
      image: `${site.domain}/jan.webp`,
      email: site.email,
      jobTitle: site.jobTitle,
      description: site.description,
      knowsLanguage: ['English', 'Filipino', 'Cebuano'],
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'General Santos City',
        addressCountry: 'PH',
      },
      sameAs: [site.linkedin],
      knowsAbout: services.items.map((s) => s.title),
    },
    {
      '@type': 'WebSite',
      '@id': `${site.domain}/#website`,
      url: `${site.domain}/`,
      name: site.name,
      publisher: { '@id': `${site.domain}/#person` },
      inLanguage: 'en-GB',
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The small script on the home page marks <html> before React starts.
    <html lang="en-GB" suppressHydrationWarning className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>
        <noscript>
          <style>{`.intro,.needs-scripts{display:none!important}`}</style>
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
            <Effects />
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
