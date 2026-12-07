// Writes out/card_rect.json: the card rectangle (output pixels) for each format. Shared by silver + BOOM cards.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cardRectFor} from '../src/components/card/rect.ts';
const here = path.dirname(fileURLToPath(import.meta.url));
const r = (W, H, mode) => {
  const c = cardRectFor(W, H, mode);
  return {frame: {w: W, h: H}, x: +c.x.toFixed(2), y: +c.y.toFixed(2), w: +c.w.toFixed(2), h: +c.h.toFixed(2), radius: +c.radius.toFixed(2)};
};
const out = {
  note: 'Output-pixel card rectangle (top-left origin) and corner radius. Poster values are at scale 1; multiply by the render scale (2 for 2160x3024).',
  '916': r(1080, 1920, 'video'),
  '169': r(1920, 1080, 'video'),
  poster: r(1080, 1512, 'poster'),
};
fs.mkdirSync(path.resolve(here, '../out'), {recursive: true});
const dst = path.resolve(here, '../out/card_rect.json');
fs.writeFileSync(dst, JSON.stringify(out, null, 2) + '\n');
console.log('wrote', dst);
