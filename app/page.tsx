import SiteNav from '@/components/layout/SiteNav';
import Footer from '@/components/layout/Footer';
import Hero from '@/components/sections/Hero';
import Gap from '@/components/sections/Gap';
import SystemSection from '@/components/sections/SystemSection';
import About from '@/components/sections/About';
import Services from '@/components/sections/Services';
import Work from '@/components/sections/Work';
import Industries from '@/components/sections/Industries';
import Stack from '@/components/sections/Stack';
import Process from '@/components/sections/Process';
import Experience from '@/components/sections/Experience';
import Testimonials from '@/components/sections/Testimonials';
import Faq from '@/components/sections/Faq';
import Contact from '@/components/sections/Contact';
import CtaBand from '@/components/sections/CtaBand';
import ApertureIntro from '@/components/ui/ApertureIntro';
import { services, site } from '@/lib/content';
import { HOMEPAGE_VISIBLE } from '@/lib/visibility';

/** Runs before the intro is drawn, so people who have seen it never see a flash
 *  of it. Also off for reduced motion and for links that point at a section. */
const introOnce = `try{var d=document.documentElement,k='gj-intro';if(localStorage.getItem(k)||location.hash||matchMedia('(prefers-reduced-motion: reduce)').matches)d.dataset.intro='off';else localStorage.setItem(k,'1')}catch(e){document.documentElement.dataset.intro='off'}`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${site.domain}/#service`,
  name: `${site.name}, Digital Marketing`,
  url: `${site.domain}/`,
  image: `${site.domain}/logo-512.png`,
  email: site.email,
  ...(site.whatsappLink ? { telephone: site.whatsapp } : {}),
  founder: { '@id': `${site.domain}/#person` },
  areaServed: ['GB', 'AU', 'US'],
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'General Santos City',
    addressCountry: 'PH',
  },
  description: site.description,
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Services',
    itemListElement: services.items.map((s) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        '@id': `${site.domain}/services/${s.slug}/#service`,
        name: s.title,
      },
    })),
  },
};

export default function Page() {
  if (!HOMEPAGE_VISIBLE) return <main id="main" aria-hidden="true" style={{ minHeight: '100dvh' }} />;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* The logo intro plays on the home page only, not on service pages. */}
      <script dangerouslySetInnerHTML={{ __html: introOnce }} />
      <ApertureIntro />
      <SiteNav home />
      <main id="main">
        {/* Problem, then approach, then offer, then proof, then who, then
            objections, then the ask. Testimonials previously sat at position
            11, roughly 2,800 words in, so the social proof arrived long after
            the decision was made. They now follow the case studies so the two
            proof blocks reinforce each other.

            Booking is asked for three times: the hero, the band straight after
            the proof, and the contact section. */}
        <Hero />
        <Gap />
        <SystemSection />
        <Services />
        <Work />
        <Testimonials />
        <CtaBand />
        <About />
        <Process />
        <Industries />
        <Stack />
        <Experience />
        <Faq />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
