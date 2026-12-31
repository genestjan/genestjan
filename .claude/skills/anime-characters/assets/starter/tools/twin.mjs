// The twin of a file: src/x.js?claude is the same code run a second time, for the other person. What it imports from beside her is a twin too, except for what both share. In a twin the colour wheel is turned: every green written in the code is an orange there, as light and as strong as it was. Whatever she has of her own is written by hand: files under girl/claude/, and places that ask CLAUDE (girl/who.js). Every other person is made in the same way (twins.mjs).
import { readFile } from 'node:fs/promises';
import { TWINS } from './twins.mjs';
export const tagOf = (id) =>
  Object.keys(TWINS)
    .map((t) => `?${t}`)
    .find((t) => id?.endsWith(t));
const SHARED = /[\\/](values|pulse|build|shapes|fuse)\.js$/,
  OWN = new RegExp(`[\\\\/]girl[\\\\/](${Object.keys(TWINS).join('|')})[\\\\/]`), // here every colour is meant as it stands
  own = (f, tag) => OWN.test(f) || (TWINS[tag.slice(1)].iris && /[\\/]iris\.js$/.test(f));
const turned = (hex, tag) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo;
  if (d < 0.02) return hex;
  const h = ((hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360;
  if (h < 66 || h > 215) return hex;
  const l = (hi + lo) / 2,
    s = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * 1.12),
    [from, far] = TWINS[tag.slice(1)].wheel,
    H = (from - ((h - 66) / 149) * far + 360) % 360,
    k = (n) => (n + H / 30) % 12,
    a = s * Math.min(l, 1 - l),
    f = (n) =>
      Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
        .toString(16)
        .padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
};
export const recolour = (code, tag = '?claude') => code.replace(/#[0-9a-fA-F]{6}(?=[0-9a-fA-F]{2}['"`]|['"`])/g, (hex) => turned(hex, tag));
export const whoIs = (tag) => {
  const who = tag.slice(1);
  return `export const WHO = '${who}', CLAUDE = ${who === 'claude'}, VESPER = ${who === 'vesper'}, TUCKED = ${!!TWINS[who].tucked};`;
};
export const twin = {
  name: 'twin',
  enforce: 'pre',
  async resolveId(source, from, o) {
    const TAG = tagOf(source) ?? (source.startsWith('.') ? tagOf(from) : null);
    if (!TAG) return null;
    const r = await this.resolve(source.replace(TAG, ''), from?.replace(TAG, ''), { ...o, skipSelf: true });
    if (!r || r.external) return r;
    const id = r.id.split('?')[0];
    return SHARED.test(id) ? id : id + TAG;
  },
  async load(id) {
    const TAG = tagOf(id);
    if (!TAG) return null;
    const f = id.slice(0, -TAG.length);
    if (/[\\/]who\.js$/.test(f)) return whoIs(TAG);
    const code = await readFile(f, 'utf8');
    return own(f, TAG) ? code : recolour(code, TAG);
  },
};
