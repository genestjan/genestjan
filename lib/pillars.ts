/**
 * The four focus areas shown as a strip under the hero copy.
 *
 * The build spec listed "Print Services" and "Security & Camera Systems".
 * Those are not services Jan offers and appear nowhere in BRIEF.md, so these
 * map to his real pillars instead. Change these if that was intended.
 */
export type Pillar = {
  id: string;
  label: string;
  hud: string;
  href: string;
};

export const pillars: Pillar[] = [
  { id: 'ads', label: 'Meta Ads', hud: 'FACEBOOK + IG', href: '/services/meta-ads/' },
  { id: 'funnels', label: 'Funnels', hud: 'CLICK TO BOOKING', href: '/services/landing-pages-and-funnels/' },
  { id: 'automation', label: 'Automation', hud: 'CRM + FOLLOW-UP', href: '/services/marketing-automation/' },
  { id: 'media', label: 'Video & Podcast', hud: 'EDITED FOR YOU', href: '/services/podcast-production/' },
];
