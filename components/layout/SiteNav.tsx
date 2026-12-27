import { nav, site } from '@/lib/content';
import Nav from './Nav';

/** The menu for every business page, with its words handed over from the copy file. */
export default function SiteNav({ home = false }: { home?: boolean }) {
  return (
    <Nav
      items={nav}
      booking={site.booking}
      whatsapp={{ label: 'WhatsApp', href: site.whatsappLink }}
      home={home}
    />
  );
}
