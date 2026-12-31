#!/usr/bin/env node
// Builds the views in a private workspace (so other packages cannot break it),
// lays them into web/index.html's regions and screenshots them.
//   NODE_PATH=$(npm root -g) node shots.js <channels-config.js> <outDir>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), os = require('os');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const config = process.argv[2], out = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'mymtv-gallery'));
if (!config) throw new Error('usage: shots.js <channels-config.js> <outDir>');
fs.mkdirSync(out, { recursive: true });

// ---- render the views
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mmgallery-'));
fs.cpSync(path.join(root, 'core/views'), path.join(work, 'views'), { recursive: true });
fs.mkdirSync(path.join(work, 'gallery'));
fs.copyFileSync(path.join(__dirname, 'main.blood'), path.join(work, 'gallery/main.blood'));
fs.writeFileSync(path.join(work, 'gallery/package.blood'), 'Package {\n    name: "gallery"\n    src: "."\n    deps: [Dep { name: "mmviews", source: .Path { path: "../views" }, caps: [] }]\n    caps: [.Stdio]\n}\n');
fs.writeFileSync(path.join(work, 'workspace.blood'), 'Workspace { members: ["views", "gallery"] }\n');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(config, 'utf8'), sandbox);
const cc = sandbox.window.CHANNEL_CONFIG;
let input = '';
Object.values(cc.sections).forEach(s => s.channels.forEach(k => {
  const i = cc.info[k] || { name: k, icon: '' };
  const icon = i.icon && i.icon[0] !== '<' ? i.icon : '';
  input += [s.name.replace(/^\S+\s/, ''), k, i.name, icon].join('\t') + '\n';
}));

const env = Object.assign({}, process.env, { PATH: path.join(os.homedir(), '.blood/bin') + ':' + process.env.PATH });
const text = cp.execFileSync('blood', ['--db', path.join(work, 'db'), 'run', 'gallery.main'], { cwd: path.join(work, 'gallery'), input, env, maxBuffer: 1 << 26 }).toString();
const V = {};
text.split(/^@@/m).slice(1).forEach(part => { const n = part.indexOf('\n'); V[part.slice(0, n)] = part.slice(n + 1).trim(); });
fs.rmSync(work, { recursive: true, force: true });
console.log(Object.keys(V).length + ' views, ' + input.split('\n').length + ' channel lines');

// ---- pages
const web = path.join(root, 'web');
const shell = fs.readFileSync(path.join(web, 'index.html'), 'utf8')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace('<head>', '<head><base href="file://' + web + '/">');

const footage = {
  dark: 'background:radial-gradient(circle at 30% 40%,#3a2b55,#07040c 70%)',
  light: 'background:linear-gradient(120deg,#fff,#dfe8ee 50%,#fff7d8)',
  busy: 'background:repeating-linear-gradient(35deg,#e8e0c8 0 40px,#c0392b 40px 70px,#2e86ab 70px 120px,#ffd23f 120px 135px,#111 135px 170px)'
};
const full = { dark: footage.dark, light: footage.light, busy: footage.busy };

const guide = (body) => ({ cls: 'is-guide lyrics-over', html: Object.assign({ nav: V['nav-channels'], side: V.side, lyrics: V.k35 }, body) });
const tv = (cls, html, f) => ({ cls: 'is-tv ' + cls, html, footage: f || 'busy' });
const PIP = [[240, 135], [360, 202], [480, 270]];
const SIZES = [[1920, 1080], [1080, 1920], [1280, 720], [1280, 800], [800, 1280], [412, 915], [360, 800], [915, 412], [800, 360], [540, 720]];
const pip = (lyr, f, extra) => ({ cls: 'is-pip is-tv ' + (extra || 'lyrics-over'), html: { lyrics: lyr, osd: V.osd, toast: V.toast, nav: V['nav-channels'] }, footage: f || 'busy' });
const PIPS = { 'pip': pip(V.k35), 'pip-long': pip(V.klong, 'light'), 'pip-ja': pip(V.kja), 'pip-count': pip(V.kcount, 'dark', 'lyrics-under') };

const SCREENS = {
  'boot': { html: { boot: V.boot } },
  'boot-error': { html: { boot: V['boot-error'] } },
  'drive-question': { html: { boot: V['drive-question'] } },
  'tv-lyrics-over': tv('lyrics-over', { lyrics: V.k35 }),
  'tv-lyrics-light': tv('lyrics-over', { lyrics: V.k80 }, 'light'),
  'tv-lyrics-dark': tv('lyrics-over', { lyrics: V.kmid }, 'dark'),
  'k00': tv('lyrics-over', { lyrics: V.k00 }, 'dark'),
  'kdone': tv('lyrics-over', { lyrics: V.kdone }, 'dark'),
  'klong': tv('lyrics-over', { lyrics: V.klong }),
  'kcount': tv('lyrics-over', { lyrics: V.kcount }, 'dark'),
  'kcount-2': tv('lyrics-over', { lyrics: V.kcount2 }, 'dark'),
  'kja': tv('lyrics-over', { lyrics: V.kja }),
  'khi': tv('lyrics-over', { lyrics: V.khi }, 'dark'),
  'tv-controls': tv('lyrics-over is-controls', { lyrics: V.k35, osd: V.osd }),
  'tv-paused-long': tv('lyrics-over is-paused', { lyrics: V.k80, osd: V['osd-long'] }),
  'lyrics-under': tv('lyrics-under', { lyrics: V.k35 }),
  'lyrics-under-long': tv('lyrics-under', { lyrics: V.klong }),
  'lyrics-under-count': tv('lyrics-under', { lyrics: V.kcount }),
  'plain-over': tv('lyrics-over', { lyrics: V.plain }),
  'plain-under': tv('lyrics-under', { lyrics: V.plain }),
  'guide-channels': guide({ guide: V.tiles }),
  'guide-list': guide({ guide: V.list }),
  'guide-years': guide({ nav: V['nav-years'], guide: V.years }),
  'guide-search': guide({ nav: V['nav-search'], guide: V.search.replace('<div id="results"></div>', '<div id="results">' + V.results + '</div>') }),
  'guide-settings': guide({ nav: V['nav-settings'], guide: V.settings }),
  'guide-settings-web': guide({ nav: V['nav-settings'], guide: V['settings-web'] }),
  'guide-empty': guide({ guide: V.empty, toast: V.toast }),
  'driving': { cls: 'is-tv is-driving lyrics-over', html: { cover: V.cover, lyrics: V.k35 }, footage: 'busy' },
  'driving-long': { cls: 'is-tv is-driving lyrics-over', html: { cover: V['cover-long'] }, footage: 'busy' }
};

function page(name, sc, freeze) {
  let h = shell.replace('<body>', '<body class="' + (sc.cls || '') + '">');
  const ids = ['lyrics', 'osd', 'nav', 'guide', 'side', 'cover', 'toast', 'boot'];
  ids.forEach(id => {
    const re = new RegExp('(<(\\w+) id="' + id + '"[^>]*>)[\\s\\S]*?(</\\2>)');
    if (id === 'boot') h = h.replace(/<div id="boot">[\s\S]*<\/div>\s*(?=<\/body>)/, () => '<div id="boot">' + (sc.html.boot || '') + '</div>\n');
    else h = h.replace(re, (m, a, t, b) => a + (sc.html[id] || '') + b);
  });
  if (sc.footage) h = h.replace('<div id="player"></div>', '<div id="player" style="' + full[sc.footage] + '"></div>');
  // Hold the karaoke at the moment its delays describe.
  if (freeze) h = h.replace('</head>', '<style>#lyrics .w,#lyrics .wf,#lyrics .wi,#lyrics .cd i{animation-play-state:paused!important}</style></head>');
  const file = path.join(out, '_' + name + '.html');
  fs.writeFileSync(file, h);
  return 'file://' + file;
}

// Layout checks that eyes tend to miss.
function audit() {
  const bad = [], W = innerWidth, H = innerHeight, phone = W < 1000, big = !phone;
  if (document.body.classList.contains('is-pip')) {
    ['#nav', '#guide', '#side', '#osd', '#toast', '#boot'].forEach(id => { if (getComputedStyle(document.querySelector(id)).display !== 'none') bad.push(id + ' visible in pip'); });
    const k = [].filter.call(document.querySelectorAll('#lyrics .kl-now, #lyrics .kl-next'), e => e.getBoundingClientRect().height);
    if (!k.length) bad.push('no lyrics in pip');
    else if (k[0].getBoundingClientRect().top < H * 0.2) bad.push('pip lyrics too tall ' + Math.round(k[0].getBoundingClientRect().top));
    return bad;
  }
  const shown = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('#stage'); };
  const name = el => el.tagName.toLowerCase() + '.' + String(el.className.baseVal === undefined ? el.className : '').replace(/ /g, '.') + ' "' + (el.textContent || '').slice(0, 24) + '"';
  if (document.documentElement.scrollWidth > W) bad.push('page scrolls sideways');
  const min = big ? 76 : 48;
  document.querySelectorAll('button, a, input').forEach(el => { if (!shown(el)) return; const r = el.getBoundingClientRect(); if (r.width < min - 0.5 || r.height < min - 0.5) bad.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + name(el)); });
  const cover = document.body.classList.contains('is-driving');
  document.querySelectorAll('body *').forEach(el => {
    if (!shown(el) || ![].some.call(el.childNodes, n => n.nodeType === 3 && n.textContent.trim())) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (cover) { if (el.closest('#cover') && size < 40) bad.push('cover text ' + size + ' ' + name(el)); }
    else if (size < (phone ? 16 : 24) && !el.closest('.btn-syncval small')) bad.push('small text ' + size + ' ' + name(el));
  });
  ['#nav', '#guide', '#side', '#osd', '#boot', '#cover'].forEach(id => { const el = document.querySelector(id); if (shown(el) && el.scrollWidth > el.clientWidth + 1) bad.push(id + ' overflows sideways by ' + (el.scrollWidth - el.clientWidth)); });
  const boxes = ['#stage', '#nav', '#guide', '#side', '#lyrics'].map(id => document.querySelector(id)).filter(el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== 'none' && r.width && r.height; });
  if (document.body.classList.contains('is-guide')) boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) bad.push(a.id + ' overlaps ' + b.id); }));
  const ly = document.querySelector('#lyrics'), osd = document.querySelector('#osd');
  const kids = [].filter.call(ly.querySelectorAll('.kl-now,.kl-next,.cd,.lp'), e => e.getBoundingClientRect().height);
  if (kids.length) {
    const r = ly.getBoundingClientRect(), top = Math.min(...kids.map(e => e.getBoundingClientRect().top)), bottom = Math.max(...kids.map(e => e.getBoundingClientRect().bottom));
    if (top < -1 || bottom > H + 1) bad.push('lyrics off screen ' + Math.round(top) + '..' + Math.round(bottom));
    if (shown(osd) && bottom > osd.getBoundingClientRect().top + 2) bad.push('lyrics under the controls by ' + Math.round(bottom - osd.getBoundingClientRect().top));
    if (!ly.querySelector('.lp') && (top < r.top - 2 || bottom > r.bottom + 2) && getComputedStyle(ly).overflow === 'hidden') bad.push('lyrics clipped in their strip ' + Math.round(top - r.top) + ' ' + Math.round(r.bottom - bottom));
  }
  const side = document.querySelector('#side');
  if (big && W > H && shown(side)) {
    const whole = [].filter.call(side.querySelectorAll('.upnext .row'), r => r.getBoundingClientRect().bottom <= H + 1).length;
    if (H >= 880 && whole < 3) bad.push('up next shows ' + whole + ' rows');
  }
  return [...new Set(bad)].slice(0, 12);
}

// With CDP=<path to cdp.js> the same screens run in an old Chromium that Playwright cannot drive.
async function oldEngine() {
  const { open } = require(path.resolve(process.env.CDP));
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  let problems = 0;
  for (const [w, h] of SIZES.concat(PIP)) {
    const b = await open('about:blank', { w, h });
    console.log(await b.eval('navigator.userAgent.match(/Chrome\\/\\d+/)[0]'));
    const go = async (url, wait) => { await b.send('Page.navigate', { url }); await new Promise(r => setTimeout(r, wait)); await b.eval('document.fonts.ready.then(() => 1)'); };
    for (const [name, sc] of Object.entries(w < 500 && h < 300 ? PIPS : SCREENS)) {
      if (only && !only.includes(name)) continue;
      await go(page(name, sc, !/is-paused/.test(sc.cls || '')), 600);
      await b.shot(path.join(out, name + '-' + w + 'x' + h + '.png'));
      const bad = await b.eval('(' + audit.toString() + ')()');
      if (bad.length) { problems += bad.length; console.log(name, w + 'x' + h, bad); }
    }
    if (w === 1280 && h === 720) {
      // The fill running in real time: three moments of one line, then paused.
      await b.send('Page.navigate', { url: page('live', tv('lyrics-over', { lyrics: V.k00 }, 'dark'), false) });
      let last = 0;
      for (const t of [500, 1100, 2000, 3400]) { await new Promise(r => setTimeout(r, t - last)); last = t; await b.shot(path.join(out, 'live-' + t + 'ms-1280x720.png')); }
      await go(page('pause74', tv('lyrics-over is-paused', { lyrics: V.k35 }, 'dark'), false), 600);
      const one = (await b.send('Page.captureScreenshot', {})).data;
      await new Promise(r => setTimeout(r, 600));
      const two = (await b.send('Page.captureScreenshot', {})).data;
      console.log('paused: picture ' + (one === two ? 'frozen' : 'moving'));
    }
    b.close();
  }
  fs.readdirSync(out).filter(f => f.endsWith('.html')).forEach(f => fs.unlinkSync(path.join(out, f)));
  console.log('layout problems: ' + problems);
}

(async () => {
  if (process.env.CDP) return oldEngine();
  const browser = await chromium.launch();
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  let problems = 0;
  for (const [w, h] of SIZES.concat(PIP)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage();
    for (const [name, sc] of Object.entries(w < 500 && h < 300 ? PIPS : SCREENS)) {
      if (only && !only.includes(name)) continue;
      await p.goto(page(name, sc, !/is-paused/.test(sc.cls || '')));
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(450);
      await p.screenshot({ path: path.join(out, name + '-' + w + 'x' + h + '.png') });
      const bad = await p.evaluate(audit);
      if (bad.length) { problems += bad.length; console.log(name, w + 'x' + h, bad); }
    }
    await ctx.close();
  }
  // is-paused must freeze the karaoke: two shots half a second apart are identical.
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const region = () => p.screenshot({ clip: { x: 0, y: 420, width: 1280, height: 260 } });
  for (const [cls, label] of [['lyrics-over is-paused', 'paused'], ['lyrics-over', 'playing']]) {
    await p.goto(page('pause-check', tv(cls, { lyrics: V.k35 }, 'dark'), false));
    await p.waitForTimeout(600);
    const a = await region();
    await p.waitForTimeout(600);
    const same = a.equals(await region());
    console.log(label + ': picture ' + (same ? 'frozen' : 'moving'));
    if (same !== (label === 'paused')) problems++;
  }
  // Reduced motion: words switch colour, nothing slides.
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(page('reduced', tv('lyrics-over', { lyrics: V.k35 }, 'dark'), true));
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(out, 'reduced-motion-1280x720.png') });
  await browser.close();
  fs.readdirSync(out).filter(f => f.endsWith('.html')).forEach(f => fs.unlinkSync(path.join(out, f)));

  // Things Chromium 74 does not have. Playwright's browser is newer and would not complain.
  const css = fs.readFileSync(path.join(web, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const banned = /(^|[\s;{])(inset|aspect-ratio|translate|rotate|scale|margin-inline|padding-inline|text-wrap)\s*:|clamp\(|(^|[^-\w])(min|max)\(|:is\(|:where\(|:has\(|focus-visible|dvh|color-mix|@container|(^|[^-.\w])gap\s*:/g;
  const hits = css.match(banned) || [];
  console.log('old-Chromium CSS violations: ' + (hits.length ? hits.join(' | ') : 'none'));
  console.log('layout problems: ' + problems);
})();
