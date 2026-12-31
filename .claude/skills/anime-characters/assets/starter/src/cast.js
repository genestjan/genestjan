// The three of them: how each is called, her colour in the page, and what she wears. To add one: references/new-character.md of the skill.
// halo, earrings, sticker: names from girl/halos.js, girl/jewels.js and girl/clover/stickers.js. figure: small changes to her body (girl/figure.js, DIALS). whole: one may draw back until her feet are seen; the others end above the knee, as in a portrait.
// emblem: her sign in the selector, drawn round 0,0 in a square of 26.
const leaf = 'M0-1.2C-1.6-3.6-6-5.4-5.4-8.6-4.9-11-1.4-11 0-8.6 1.4-11 4.9-11 5.4-8.6 6-5.4 1.6-3.6 0-1.2Z',
  ray = [11.5, 9.6, 10.8, 9.2, 11.8, 9.8, 11],
  tilt = [3, -3, 2, 4, -2, 1];

export const CAST = [
  {
    id: 'clover',
    name: 'Clover',
    colour: '#6fdc9b',
    halo: 'shards',
    earrings: 'card',
    sticker: 'clover',
    figure: { belly: -0.073, waist: 0.007, bust: -0.054 },
    hello: 'wink',
    load: () => import('./person.js'),
    emblem: [45, 135, 225, 315].map((a) => `<path d="${leaf}" transform="rotate(${a})"/>`).join(''),
  },
  {
    id: 'claude',
    name: 'Claude',
    colour: '#ff9a4d',
    halo: 'mascot',
    earrings: 'card',
    sticker: 'clover',
    hello: 'sweet',
    load: () => import('./person.js?claude'),
    emblem: Array.from(
      { length: 12 },
      (_, i) => `<path d="M-1.05-1.5L-.95${-ray[i % 7]}h1.9L1.05-1.5Z" transform="rotate(${i * 30 + tilt[i % 6]})"/>`,
    ).join(''),
  },
  {
    id: 'vesper',
    name: 'Vesper',
    colour: '#f0455a',
    halo: 'star',
    earrings: 'chain',
    sticker: null,
    whole: true,
    hello: 'doubt',
    load: () => import('./person.js?vesper'),
    emblem: '<path d="M0-12.5 1.7-4.1 5.6-5.6 4.1-1.7 10-0 4.1 1.7 5.6 5.6 1.7 4.1 0 12.5-1.7 4.1-5.6 5.6-4.1 1.7-10 0-4.1-1.7-5.6-5.6-1.7-4.1Z"/>',
  },
];

export const byId = (id) => CAST.find((c) => c.id === id);
