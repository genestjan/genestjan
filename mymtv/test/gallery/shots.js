#!/usr/bin/env node
// Builds the views in a private workspace (so other packages cannot break it),
// lays them into web/index.html's regions and screenshots them.
//   NODE_PATH=$(npm root -g) node shots.js <channels-config.js> <outDir>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), os = require('os');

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

// ---- one page per window size; screens are swapped in, as the host does
const web = path.join(root, 'web');
const { open } = require(path.resolve(process.env.CDP || path.join(os.homedir(), 'cdp.js')));
const REGIONS = ['lyrics', 'osd', 'nav', 'guide', 'side', 'cover', 'sheet', 'toast', 'boot'];
let shell = fs.readFileSync(path.join(web, 'index.html'), 'utf8')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace('<head>', '<head><base href="file://' + web + '/">');
if (!/id="sheet"/.test(shell)) { console.log('NOTE: index.html has no #sheet; injected'); shell = shell.replace('<div id="toast"', '<div id="sheet"></div><div id="toast"'); }
const shellFile = path.join(out, '_shell.html');
fs.writeFileSync(shellFile, shell);
const bootStatic = shell.match(/<div id="boot">([\s\S]*)<\/div>\s*(?=<\/body>)/)[1];

// The host's part, stubbed. Pictures are drawn here: flat shapes, no people.
function paint(screen) {
  const root = document.documentElement, body = document.body;
  body.className = screen.cls;
  for (const id of Object.keys(screen.html)) document.getElementById(id).innerHTML = screen.html[id];
  const svg = (n) => {
    const h = (n * 67) % 360;
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="hsl(' + h + ',55%,28%)"/><circle cx="' + (60 + n * 31 % 200) + '" cy="70" r="44" fill="hsl(' + (h + 150) % 360 + ',80%,62%)"/><path d="M0 180L90 90l70 60 60-80 100 110z" fill="hsl(' + (h + 40) % 360 + ',60%,16%)"/></svg>');
  };
  document.querySelectorAll('img[data-src]').forEach(i => {
    const m = i.getAttribute('data-src').match(/pic(\d+)/), n = m ? +m[1] : 0;
    if (n === 7) i.classList.add('is-missing'); else i.src = svg(n || 9);
  });
  document.querySelectorAll('.clock').forEach(e => e.textContent = '21:47');
  document.querySelectorAll('.t-now').forEach(e => e.textContent = '1:24');
  document.querySelectorAll('.t-dur').forEach(e => e.textContent = '4:12');
  document.querySelectorAll('input.seek').forEach(e => e.value = 333);
  root.style.setProperty('--p', '0.333');
  ['--ly-size', '--ly-from', '--ly-to'].forEach((v, i) => screen.ly && screen.ly[i] ? root.style.setProperty(v, screen.ly[i]) : root.style.removeProperty(v));
  // Safe-area insets cannot be produced here, so the variables are set as an iPhone would.
  ['--sat', '--sar', '--sab', '--sal'].forEach((v, i) => screen.safe ? root.style.setProperty(v, screen.safe[i] + 'px') : root.style.removeProperty(v));
  const player = document.getElementById('player');
  player.style.background = 'repeating-linear-gradient(35deg,#e8e0c8 0 40px,#c0392b 40px 70px,#2e86ab 70px 120px,#ffd23f 120px 135px,#111 135px 170px)';
  if (screen.dark) player.style.background = 'radial-gradient(circle at 30% 40%,#3a2b55,#07040c 70%)';
  let st = document.getElementById('hold');
  if (!st) { st = document.createElement('style'); st.id = 'hold'; document.head.appendChild(st); }
  st.textContent = screen.live ? '' : '#lyrics .w,#lyrics .wf,#lyrics .wi,#lyrics .cd i,.preview .w,.preview .wf,.preview .wi{animation-play-state:paused!important}#boot-msg::after,.eq i{animation-delay:-1.2s!important;animation-play-state:paused!important}';
  return document.fonts.ready.then(() => new Promise(r => setTimeout(r, 420))).then(() => 1);
}

const BASE = 'lf-clean le-outline lx-wipe lyrics-over ';
function scr(cls, html, extra) {
  const full = {}; REGIONS.forEach(id => full[id] = html[id] === undefined ? '' : V[html[id]] === undefined ? html[id] : V[html[id]]);
  return Object.assign({ cls: BASE + cls, html: full }, extra);
}
const live = (cls, more, extra) => scr('is-tv ' + cls, Object.assign({ lyrics: 'k35', side: 'side', nav: 'nav-live' }, more), extra);
const guide = (page, nav, more) => scr('is-guide', Object.assign({ guide: page, nav: 'nav-' + (nav || 'channels'), side: 'side', lyrics: 'k35' }, more));
const SCREENS = {
  'boot-static': scr('', { boot: bootStatic }),
  'boot': scr('', { boot: 'boot' }),
  'boot-error': scr('', { boot: 'boot-error' }),
  'drive-question': scr('', { boot: 'drive-question' }),
  'live': live('', {}),
  'live-controls': live('is-controls', { osd: 'osd' }),
  'live-long': live('is-controls is-paused', { osd: 'osd-long', side: 'side-long', lyrics: 'klong', toast: 'toast' }),
  'live-under': live('lyrics-under', {}),
  'live-under-ja': live('lyrics-under', { lyrics: 'kja' }),
  'live-count': live('', { lyrics: 'kcount' }, { dark: 1 }),
  'live-hi': live('', { lyrics: 'khi' }, { dark: 1 }),
  'live-plain': live('', { lyrics: 'plain' }),
  'live-plain-under': live('lyrics-under', { lyrics: 'plain' }),
  'channels': guide('channels'),
  'list': guide('list'),
  'crate': guide('crate', 'crate'),
  'crate-nosel': guide('crate-nosel', 'crate'),
  'years': guide('years'),
  'tiles': guide('tiles'),
  'search': guide(V.search.replace('<div id="results"></div>', '<div id="results">' + V.results + '</div>'), 'search'),
  'settings': guide('settings', 'settings'),
  'settings-web': guide('settings-web', 'settings'),
  'audio': scr('is-tv is-audio', { cover: 'cover-audio', nav: 'nav-live', side: 'side', lyrics: 'k35' }),
  'driving': scr('is-tv is-audio is-driving', { cover: 'cover-drive', nav: 'nav-live', side: 'side', lyrics: 'k35' }),
  'driving-long': scr('is-tv is-driving', { cover: 'cover-long', lyrics: 'k35' }),
  'sheet': live('is-sheet is-controls', { sheet: 'sheet', osd: 'osd' }),
  'sheet-neon': scr('is-tv is-sheet lf-script le-box lx-glow lt-neon', { sheet: 'sheet-neon', lyrics: 'k35', side: 'side', nav: 'nav-live' }, { ly: ['1.5', '#ffffff', '#00e5ff'] }),
  'playlists': guide('playlists', 'crate'),
  'playlists-empty': guide('playlists-empty', 'crate'),
  'playlist': guide('playlist', 'crate'),
  'playlist-asking': guide('playlist-asking', 'crate'),
  'playlist-empty': guide('playlist-empty', 'crate'),
  'panel-live': live('is-sheet', { sheet: 'plpanel' }),
  'panel-guide': scr('is-guide is-sheet', { guide: 'list', nav: 'nav-channels', side: 'side', lyrics: 'k35', sheet: 'plpanel' }),
  'blocked': live('is-blocked', {}),
  'blocked-controls': live('is-blocked is-controls', { osd: 'osd', lyrics: 'kcount' }),
  'panel-audio': scr('is-tv is-audio is-sheet', { cover: 'cover-audio', nav: 'nav-live', side: 'side', lyrics: 'k35', sheet: 'plpanel' }),
  'panel-drive': scr('is-tv is-audio is-driving is-sheet', { cover: 'cover-drive', nav: 'nav-live', side: 'side', lyrics: 'k35', sheet: 'plpanel' }),
  'audio-toast': scr('is-tv is-audio', { cover: 'cover-audio', nav: 'nav-live', side: 'side', lyrics: 'k35', toast: 'toast' }),
  'pip': live('is-pip', {}),
  'pip-long': live('is-pip', { lyrics: 'klong' }),
  'pip-drive': scr('is-tv is-driving is-pip', { cover: 'cover-drive', lyrics: 'k35' })
};
const sty = (name, cls, lyr, size, at) => { SCREENS[name] = scr('is-tv ' + cls, { lyrics: lyr || 'kes', side: 'side', nav: 'nav-live' }, { dark: at === 'dark', ly: size ? [size] : null }); };
for (const fx of ['wipe', 'fade', 'pop', 'glow', 'line']) sty('fx-' + fx, 'lx-' + fx, 'kes', null, 'dark');
for (const f of ['easy', 'tall', 'marker', 'comic', 'vhs', 'retro', 'script']) sty('lf-' + f, 'lf-' + f, 'kes', '1.5');
for (const fx of ['wipe', 'fade', 'pop', 'glow', 'line']) sty('fx-' + fx + '-wait', 'lx-' + fx, 'kcount', null, 'dark');
sty('le-shadow', 'le-shadow'); sty('le-box', 'le-box'); sty('neon', 'lt-neon'); sty('buffering', 'is-buffering', 'k35');
const FX = Object.keys(SCREENS).filter(k => /^(fx|lf|le)-|^neon|^buffering/.test(k));

// Layout checks that eyes tend to miss.
function audit() {
  const bad = [], W = innerWidth, H = innerHeight, big = W > H && W >= 1000 && H >= 600, B = document.body.classList;
  const $ = s => document.querySelector(s);
  const vis = e => { if (!e) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const R = e => e.getBoundingClientRect();
  const hit = (a, b) => Math.min(R(a).right, R(b).right) - Math.max(R(a).left, R(b).left) > 2 && Math.min(R(a).bottom, R(b).bottom) - Math.max(R(a).top, R(b).top) > 2;
  const name = e => e.tagName.toLowerCase() + '.' + String(e.getAttribute('class') || '').replace(/ /g, '.') + ' "' + (e.textContent || '').slice(0, 20) + '"';
  if (B.contains('is-pip')) {
    ['#nav', '#guide', '#side', '#osd', '#sheet', '#toast', '#boot'].forEach(s => { if (vis($(s))) bad.push(s + ' visible in pip'); });
    if (!B.contains('is-driving')) {
      const k = $('#lyrics .kl-now');
      if (!vis(k)) bad.push('no lyrics in pip'); else if (R(k).top < H * 0.2 || R(k).left < -1 || R(k).right > W + 1) bad.push('pip lyrics ' + Math.round(R(k).top) + ' ' + Math.round(R(k).width));
    }
    return bad;
  }
  if (document.documentElement.scrollWidth > W) bad.push('page scrolls sideways');
  if (B.contains('is-blocked')) {
    const r = R($('#stage'));
    for (const [fx, fy] of [[.5, .5], [.4, .45], [.6, .55]]) { const t = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (!t || t.id !== 'player') bad.push('centre of the picture is covered by ' + (t && name(t))); }
  }
  document.querySelectorAll('input[type=text], input[type=search]').forEach(e => { if (vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16) bad.push('input under 16px'); });
  const min = big ? 76 : 48;
  // A target counts when its centre is really on screen and not under something else.
  const onTop = e => { const r = R(e), x = r.left + r.width / 2, y = r.top + r.height / 2; const t = document.elementFromPoint(x, y); return t && (t === e || e.contains(t)); };
  document.querySelectorAll('button, a, input').forEach(e => { if (!vis(e) || !onTop(e)) return; const r = R(e); if (r.width < min - 0.5 || r.height < min - 0.5) bad.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + name(e)); });
  document.querySelectorAll('body *').forEach(e => { if (!vis(e) || e.closest('#stage') || e.tagName === 'text' || ![].some.call(e.childNodes, n => n.nodeType === 3 && n.textContent.trim())) return; const s = parseFloat(getComputedStyle(e).fontSize); if (s && s < (big ? 18 : 11.5)) bad.push('small text ' + s + ' ' + name(e)); });
  ['#nav', '#guide', '#side', '#sheet', '#boot', '#cover'].forEach(s => { const e = $(s); if (vis(e) && e.scrollWidth > e.clientWidth + 1) bad.push(s + ' overflows sideways by ' + (e.scrollWidth - e.clientWidth)); });
  // Nothing may sit across the picture that is not meant to.
  const stage = $('#stage');
  if ((B.contains('is-guide') || B.contains('is-audio')) && !(B.contains('is-guide') && B.contains('is-sheet')) && !B.contains('is-driving')) {
    const r = R(stage); if (r.width < 199.5 || r.height < 199.5) bad.push('player ' + Math.round(r.width) + 'x' + Math.round(r.height));
    ['#nav', '#guide', '#side', '.chead', '.ctext', '.cover-btns', '.chtab', '#sheet'].forEach(s => document.querySelectorAll(s).forEach(e => { if (vis(e) && hit(stage, e)) bad.push(s + ' covers the player'); }));
  }
  if (vis($('#cover'))) {
    const parts = [].filter.call(document.querySelectorAll('.chead > *, .ctext, .cover-btns .btn, .chtab, .deck'), vis);
    parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (!a.classList.contains('deck') && !b.classList.contains('deck') && hit(a, b)) bad.push(name(a) + ' overlaps ' + name(b)); }));
    parts.forEach(a => { const r = R(a); if (r.bottom > H + 1) bad.push('off screen ' + name(a)); });
  }
  const words = [].filter.call(document.querySelectorAll('#lyrics .kl-now, #lyrics .kl-next, #lyrics .cd, #lyrics .lp'), vis);
  if (words.length && vis($('#lyrics')) && !vis($('#cover'))) {
    const box = R($('#lyrics'));
    words.forEach(w => {
      if (R(w).top < box.top - 2 || R(w).bottom > box.bottom + 2 || R(w).left < -1 || R(w).right > W + 1) bad.push('lyrics clipped ' + name(w) + ' ' + Math.round(R(w).top - box.top) + '/' + Math.round(box.bottom - R(w).bottom));
      ['.titlecard', '.bar', '.brand', '.clockpill', '#sheet', '.phead', '#nav', '.side-in .pinfo', '#guide'].forEach(s => { const e = $(s); if (vis(e) && !(s === '#guide' && !B.contains('is-guide')) && hit(w, e)) bad.push('lyrics over ' + s); });
    });
  }
  // Spaced words must show a gap (they did not when the line was display:table).
  document.querySelectorAll('#lyrics .kl-now .w').forEach(a => { const n = a.nextSibling, b = a.nextElementSibling; if (b && n.nodeType === 3 && R(a).width && R(a).top === R(b).top && R(b).left - R(a).right < 1) bad.push('words run together'); });
  return [...new Set(bad)].slice(0, 10);
}

(async () => {
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const sizes = (process.env.SIZES || '1920x1080,1280x720,1080x1920,960x1080,800x1280,412x915,360x800,915x412,480x270,240x135,390x844,844x390').split(',').map(s => s.split('x').map(Number));
  let problems = 0, shots = 0;
  for (const [w, h] of sizes) {
    const b = await open('file://' + shellFile, { w, h });
    if (!shots) console.log(await b.eval('navigator.userAgent.match(/Chrome\\/\\d+/)[0]'));
    const pip = w < 500 && h < 300;
    for (const [name, sc] of Object.entries(SCREENS)) {
      if (pip !== /^pip/.test(name)) continue;
      if (only ? !only.includes(name) && !(only.includes('FX') && FX.includes(name)) : FX.includes(name) && !(w === 1920 || w === 412)) continue;
      const safe = process.env.SAFE ? (w > h ? [0, 47, 21, 47] : [47, 0, 34, 0]) : null;
      await b.eval('(' + paint.toString() + ')(' + JSON.stringify(Object.assign({ safe }, sc)) + ')');
      await b.shot(path.join(out, name + '-' + w + 'x' + h + '.png'));
      shots++;
      const bad = await b.eval('(' + audit.toString() + ')()');
      if (bad.length) { problems += bad.length; console.log(name, w + 'x' + h, bad.join(' ; ')); }
    }
    if (process.env.LIVE && w === 1280) {
      for (const [cls, label] of [['', 'playing'], ['is-paused', 'paused'], ['is-buffering', 'buffering']]) {
        await b.eval('(' + paint.toString() + ')(' + JSON.stringify(live(cls, { lyrics: 'k00' }, { live: 1, dark: 1 })) + ')');
        const one = (await b.send('Page.captureScreenshot', {})).data;
        await new Promise(r => setTimeout(r, 700));
        console.log(label + ': picture ' + (one === (await b.send('Page.captureScreenshot', {})).data ? 'frozen' : 'moving'));
      }
    }
    b.close();
  }
  fs.unlinkSync(shellFile);
  // Things Chromium 74 does not have.
  const css = fs.readFileSync(path.join(web, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const banned = /(^|[\s;{])(inset|aspect-ratio|translate|rotate|scale|margin-inline|padding-inline|text-wrap|backdrop-filter|content-visibility)\s*:|overflow\s*:\s*[a-z]+\s+[a-z]+|clamp\(|(^|[^-\w])(min|max)\(|:is\(|:where\(|:has\(|focus-visible|dvh|color-mix|@container|(^|[^-.\w])gap\s*:/g;
  const hits = css.match(banned) || [];
  console.log('old-Chromium CSS violations: ' + (hits.length ? hits.join(' | ') : 'none'));
  console.log(shots + ' shots, layout problems: ' + problems);
  process.exit(0);
})();
