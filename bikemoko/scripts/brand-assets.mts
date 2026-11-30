// Regenerates every Bikemoko icon and splash image from src/brand/geometry.ts.
// Run: node --experimental-strip-types scripts/brand-assets.mts   (needs Playwright + Chromium)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { badgeSvg } from '../src/brand/geometry.ts';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(execFileSync('node', ['-e', "console.log(require.resolve('playwright'))"], { cwd: '/', encoding: 'utf8' }).trim()); }
const F = path.join(root, 'node_modules/@fontsource/montserrat/files/');
const font = (w: number) => fs.readFileSync(`${F}montserrat-latin-${w}-normal.woff2`).toString('base64');
const CSS = `@font-face{font-family:Montserrat;font-weight:800;src:url(data:font/woff2;base64,${font(800)})}@font-face{font-family:Montserrat;font-weight:700;src:url(data:font/woff2;base64,${font(700)})}html,body{margin:0;background:transparent}`;

const write = (rel: string, data: string | Buffer) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
};

// Vector files
const mark = badgeSvg({ id: 'fav', text: false });
const full = badgeSvg({ id: 'full', text: true });
write('public/favicon.svg', mark);
write('public/brand/logo.svg', full);

const browser = await pw.chromium.launch();
const page = await browser.newPage();
async function png(rel: string, size: number, svg: string, opts: { bg?: string; pad?: number } = {}) {
  const pad = opts.pad ?? 0;
  const inner = size - 2 * pad;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>${CSS}body{width:${size}px;height:${size}px;background:${opts.bg ?? 'transparent'};display:grid;place-items:center}svg{width:${inner}px;height:${inner}px;display:block}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  write(rel, await page.screenshot({ omitBackground: !opts.bg, type: 'png' }));
}

// Web / PWA
await png('public/icons/icon-192.png', 192, mark);
await png('public/icons/icon-512.png', 512, mark);
await png('public/icons/maskable-512.png', 512, mark, { bg: '#000', pad: 52 });
await png('public/icons/logo-1024.png', 1024, full);
await png('public/apple-touch-icon.png', 180, mark, { bg: '#000' });

// Windows installer icon (multi-size .ico built from the 256px PNG)
await png('build/icon-256.png', 256, mark);

// Android launcher icons. Legacy = round badge. Adaptive = gear and tools on black, kept in the safe zone.
const dens: Record<string, number> = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const fg = badgeSvg({ id: 'fg', text: false }).replace(/<circle class="bm-badge"[^>]*\/>/, '');
for (const [d, k] of Object.entries(dens)) {
  await png(`android-res/mipmap-${d}/ic_launcher.png`, Math.round(48 * k), mark);
  await png(`android-res/mipmap-${d}/ic_launcher_round.png`, Math.round(48 * k), mark);
  // 108dp canvas; the visible area is the centre 72dp, so pad by 18dp plus breathing room.
  await png(`android-res/mipmap-${d}/ic_launcher_foreground.png`, Math.round(108 * k), fg, { pad: Math.round(24 * k) });
}
write('android-res/values/ic_launcher_background.xml', '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#000000</color>\n</resources>\n');

// Android splash (shown by the system before the web view loads): full logo centred on black.
const splashSvg = badgeSvg({ id: 'sp', text: true });
for (const [name, w, h] of [['drawable', 480, 320], ['drawable-port-xxhdpi', 1080, 1920], ['drawable-land-xxhdpi', 1920, 1080], ['drawable-port-xhdpi', 720, 1280], ['drawable-land-xhdpi', 1280, 720], ['drawable-port-hdpi', 480, 800], ['drawable-land-hdpi', 800, 480], ['drawable-port-mdpi', 320, 480], ['drawable-land-mdpi', 480, 320], ['drawable-port-xxxhdpi', 1280, 1920], ['drawable-land-xxxhdpi', 1920, 1280]] as const) {
  const s = Math.round(Math.min(w, h) * 0.55);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>${CSS}body{width:${w}px;height:${h}px;background:#000;display:grid;place-items:center}svg{width:${s}px;height:${s}px}</style>${splashSvg}`);
  await page.evaluate(() => document.fonts.ready);
  write(`android-res/${name}/splash.png`, await page.screenshot({ type: 'png' }));
}
await browser.close();
console.log('Brand assets written.');
