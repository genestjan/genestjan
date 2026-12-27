import type { MetadataRoute } from 'next';
import { site, services } from '@/lib/content';
import { HOMEPAGE_VISIBLE } from '@/lib/visibility';

export const dynamic = 'force-static';

/** Update this when the words on the pages change. Google ignores the date once
 *  it catches it being wrong. */
const WORDS_CHANGED = '2026-12-24';

export default function sitemap(): MetadataRoute.Sitemap {
  if (!HOMEPAGE_VISIBLE) return [];
  // Business pages only. The other projects on this domain keep their addresses
  // but are not part of what this site asks search engines to rank.
  return [
    { url: `${site.domain}/`, lastModified: WORDS_CHANGED },
    ...services.items.map((s) => ({
      url: `${site.domain}/services/${s.slug}/`,
      lastModified: WORDS_CHANGED,
    })),
    { url: `${site.domain}/privacy/`, lastModified: WORDS_CHANGED },
  ];
}
