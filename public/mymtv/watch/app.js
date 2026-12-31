// MyMTV host. All logic and markup live in mymtv.wasm; see ../CONTRACT.md.
// Must run on Chromium 74: no optional chaining, no ??, no class fields.
(function () {
  'use strict';

  var bridge = window.MyMTVHost || null;
  // Before anything else: tells the shell that the page's script runs at all.
  try { if (bridge && bridge.alive) bridge.alive(); } catch (e) { console.warn(e); }
  var doc = document;
  var encoder = new TextEncoder();
  var decoder = new TextDecoder();
  var core = null;       // { memory, blood_alloc, blood_free, mm_* }
  var handle = null;
  var ready = false;     // the boot event has been queued
  var dead = false;      // the wasm trapped: never call it again
  var queue = [];        // events waiting for the core; before boot they just collect here
  var draining = false;

  function byId(id) { return id === 'body' ? doc.body : doc.getElementById(id); }
  function noop() {}

  // ---------------------------------------------------------------- wasm

  // u64 handles need BigInt at the JS boundary, which only exists from Chromium 85.
  // This shim module keeps the handle inside wasm and exports i32-only functions:
  // open(ptr,len)->ok, catalog/send/take(ptr,len)->u32. It imports c.o/k/s/t.
  var SHIM = new Uint8Array([0,97,115,109,1,0,0,0,1,20,3,96,2,127,127,1,126,96,3,126,127,127,1,127,96,2,127,127,1,127,2,25,4,1,99,1,111,0,0,1,99,1,107,0,1,1,99,1,115,0,1,1,99,1,116,0,1,3,5,4,2,2,2,2,6,6,1,126,1,66,0,11,7,32,4,4,111,112,101,110,0,4,7,99,97,116,97,108,111,103,0,5,4,115,101,110,100,0,6,4,116,97,107,101,0,7,10,49,4,14,0,32,0,32,1,16,0,36,0,35,0,80,69,11,10,0,35,0,32,0,32,1,16,1,11,10,0,35,0,32,0,32,1,16,2,11,10,0,35,0,32,0,32,1,16,3,11]);

  function wrapWasm(x) {
    if (x.__wasm_call_ctors) x.__wasm_call_ctors();
    ['memory', 'blood_alloc', 'blood_free', 'mm_open', 'mm_catalog', 'mm_send', 'mm_take'].forEach(function (name) {
      if (!x[name]) throw new Error('missing export ' + name);
    });
    return WebAssembly.instantiate(SHIM, { c: { o: x.mm_open, k: x.mm_catalog, s: x.mm_send, t: x.mm_take } }).then(function (r) {
      var s = r.instance.exports;
      return {
        memory: x.memory, blood_alloc: x.blood_alloc, blood_free: x.blood_free,
        mm_open: function (p, n) { return s.open(p, n) ? true : null; },
        mm_catalog: function (h, p, n) { return s.catalog(p, n); },
        mm_send: function (h, p, n) { return s.send(p, n); },
        mm_take: function (h, p, n) { return s.take(p, n); }
      };
    });
  }

  function loadCore() {
    var local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (local && window.__mymtvTestCore) return Promise.resolve(window.__mymtvTestCore);
    var url = 'mymtv.wasm';
    function buffered() {
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error(url + ' ' + r.status);
        return r.arrayBuffer();
      }).then(function (b) { return WebAssembly.instantiate(b, {}); });
    }
    var made = WebAssembly.instantiateStreaming
      ? WebAssembly.instantiateStreaming(fetch(url), {}).catch(buffered)
      : buffered();
    return made.then(function (r) { return wrapWasm(r.instance.exports); });
  }

  // Copy bytes into wasm memory, run fn(ptr, len), free. A trap skips the free on purpose.
  function withBytes(bytes, fn) {
    var size = bytes.length || 1;
    var ptr = core.blood_alloc(size, 16) >>> 0;
    if (!ptr) throw new Error('out of memory');
    new Uint8Array(core.memory.buffer).set(bytes, ptr); // view made after alloc: memory may have grown
    var result = fn(ptr, bytes.length);
    core.blood_free(ptr, size);
    return result;
  }

  function exchange(event) {
    var len = withBytes(encoder.encode(event), function (p, n) { return core.mm_send(handle, p, n); }) >>> 0;
    if (!len) return '';
    var ptr = core.blood_alloc(len, 16) >>> 0;
    if (!ptr) throw new Error('out of memory');
    var got = core.mm_take(handle, ptr, len) >>> 0;
    var text = decoder.decode(new Uint8Array(core.memory.buffer, ptr, got));
    core.blood_free(ptr, len);
    return text;
  }

  function send(event) {
    if (dead) return;
    queue.push(event);
    pump();
  }

  function pump() {
    // Events raised while commands are being applied are picked up by the running loop.
    if (!ready || draining) return;
    draining = true;
    try {
      while (queue.length && !dead) {
        var out;
        try { out = exchange(queue.shift()); } catch (e) { fatal('Something went wrong inside MyMTV.', e); break; }
        out.split('\n').forEach(apply);
      }
    } finally { draining = false; }
  }

  function fatal(message, error) {
    console.error(message, error);
    dead = true;
    queue.length = 0;
    clearLoadTimers();
    clearTimeout(apiTimer);
    clearTimeout(stallTimer);
    stopPoll();
    try { if (playerReady) player.pauseVideo(); } catch (e) { /* player already gone */ }
    if (doc.getElementById('fatal')) return;
    var box = doc.createElement('div');
    box.id = 'fatal';
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000;color:#fff;font:28px sans-serif;text-align:center;padding:32px';
    var p = doc.createElement('p');
    p.textContent = message;
    var b = doc.createElement('button');
    b.type = 'button';
    b.textContent = 'Reload';
    b.style.cssText = 'font:inherit;padding:18px 48px';
    b.addEventListener('click', function () { location.reload(); });
    box.appendChild(p);
    box.appendChild(b);
    doc.body.appendChild(box);
    b.focus();
  }

  // ---------------------------------------------------------------- commands

  var UNESCAPED = { '\\': '\\', n: '\n', t: '\t' };
  function unescapeField(s) { return s.replace(/\\([\\nt])/g, function (m, c) { return UNESCAPED[c]; }); }
  function escapeValue(s) { return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t'); }

  function sameAct(root, act, arg) {
    return Array.prototype.filter.call(root.querySelectorAll('[data-act]'), function (n) {
      return n.getAttribute('data-act') === act && n.getAttribute('data-arg') === arg;
    });
  }

  var TEXT_BOX = 'textarea, input:not([type=file])';

  // The text box of the same form (or the search box) after its region was drawn again.
  function sameBox(root, box) {
    if (box.id === 'q') return root.querySelector('#q');
    var form = box.form;
    var next = form && sameAct(root, form.getAttribute('data-act'), form.getAttribute('data-arg'))
      .filter(function (n) { return n.tagName === 'FORM'; })[0];
    return next ? next.querySelector(TEXT_BOX) : null;
  }

  function setHtml(el, html) {
    var a = doc.activeElement;
    // #lyrics is animated by inline delays from the core: apply at once, touch nothing else.
    if (el.id === 'lyrics' || !a || a === el || !el.contains(a)) { el.innerHTML = html; return; }
    var isText = a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && (a.id === 'q' || /^(text|password|search|url)$/.test(a.type)));
    var value = a.value, from = a.selectionStart, to = a.selectionEnd;
    var act = a.getAttribute('data-act'), arg = a.getAttribute('data-arg');
    var index = act === null ? 0 : sameAct(el, act, arg).indexOf(a);
    el.innerHTML = html;
    var next = isText ? sameBox(el, a) : a.classList.contains('seek') ? el.querySelector('input.seek')
      : act === null ? null : sameAct(el, act, arg)[index];
    if (!next) return;
    if (isText) next.value = value; // the user may have typed past what the core last saw
    next.focus({ preventScroll: true });
    if (isText && from !== null) next.setSelectionRange(from, to);
  }

  // Long lines in a big font: shrink them until the box holds them, never cut them off.
  function fitLyrics() {
    var box = byId('lyrics'), words = box.firstElementChild, fit = 1;
    if (!words) return;
    box.style.removeProperty('--fit');
    for (var i = 0; i < 4; i++) {
      var css = getComputedStyle(box);
      var room = box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      if (!(room > 0) || words.offsetHeight <= room) return;
      fit = Math.max(0.4, fit * Math.max(0.6, Math.sqrt(room / words.offsetHeight) * 0.98));
      box.style.setProperty('--fit', String(fit));
    }
  }

  var left = 0; // how far down the page was when a song list was opened from it
  function scrollRegion(el, where) {
    if (where === 'top') { el.scrollTop = 0; el.scrollLeft = 0; return; }
    if (where === 'back') { el.scrollTop = left; return; }
    var child = where.indexOf('into:') === 0 && doc.getElementById(where.slice(5));
    if (!child) return;
    // Not scrollIntoView: that would also scroll the page behind the region.
    var box = el.getBoundingClientRect(), c = child.getBoundingClientRect();
    el.scrollTop += c.top - box.top - (box.height - c.height) / 2;
    el.scrollLeft += c.left - box.left - (box.width - c.width) / 2;
  }

  // ---- what the host fills wherever it appears: clock, progress, pictures

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function each(root, selector, fn) { Array.prototype.forEach.call(root.querySelectorAll(selector), fn); }

  function paintClocks(root) {
    var now = new Date(), text = two(now.getHours()) + ':' + two(now.getMinutes());
    each(root, '.clock', function (el) { el.textContent = text; });
  }

  var clockTimer = 0;
  function tick() {
    clearTimeout(clockTimer);
    paintClocks(doc);
    clockTimer = setTimeout(tick, 60020 - Date.now() % 60000); // just after the next minute
  }

  var place = null;    // the last `progress`: { at: 0..1000, now, length }
  var held = null;     // the seek bar under a finger
  var waiting = {};    // region id -> newest html, held back while its seek bar is under a finger

  function paintProgress(root) {
    if (!place) return;
    each(root, '.t-now', function (el) { el.textContent = place.now; });
    each(root, '.t-dur', function (el) { el.textContent = place.length; });
    each(root, 'input.seek', function (el) { if (el !== held) el.value = place.at; });
    if (!held) doc.documentElement.style.setProperty('--p', place.at / 1000);
  }

  var observers = {};  // one per region, dropped when the region is replaced
  var pictures = {};   // url -> false when YouTube only has its grey placeholder, true once loaded

  function showPicture(img) {
    var url = img.getAttribute('data-src'), allowed = false;
    try { allowed = new URL(url).origin === 'https://i.ytimg.com'; } catch (e) { /* not a URL */ }
    function missing() { img.classList.add('is-missing'); }
    if (!allowed || pictures[url] === false) { missing(); return; }
    img.onerror = missing; // not remembered: it may only be the network
    img.onload = function () {
      pictures[url] = img.naturalWidth !== 120;
      if (!pictures[url]) missing();
    };
    img.src = url;
  }

  function watchPictures(region) {
    if (observers[region.id]) observers[region.id].disconnect();
    delete observers[region.id];
    var later = [];
    each(region, 'img[data-src]', function (img) {
      if (pictures[img.getAttribute('data-src')] === undefined) later.push(img);
      else showPicture(img); // seen before: no flicker on a re-render
    });
    if (!later.length) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        showPicture(entry.target);
      });
      // The margin only works from the box that scrolls, which is the region.
    }, { root: getComputedStyle(region).position === 'static' ? null : region, rootMargin: '300px' });
    later.forEach(function (img) { observer.observe(img); });
    observers[region.id] = observer;
  }

  // A shelf is drawn again when the song changes: each row stays where it was scrolled to.
  function shelfRows(root) {
    var seen = {};
    return Array.prototype.map.call(root.querySelectorAll('.shelf-row'), function (row) {
      var title = row.parentNode.querySelector('h2, h3');
      var key = title ? title.textContent : '';
      seen[key] = (seen[key] || 0) + 1;
      return { row: row, key: key + '\t' + seen[key] };
    });
  }

  var toastTimer = 0;

  function renderRegion(id, html) {
    var el = byId(id);
    if (held && el.contains(held)) { waiting[id] = html; return; }
    delete waiting[id];
    var at = {};
    shelfRows(el).forEach(function (s) { at[s.key] = s.row.scrollLeft; });
    setHtml(el, html);
    shelfRows(el).forEach(function (s) { if (at[s.key]) s.row.scrollLeft = at[s.key]; });
    if (id === 'lyrics') { fitLyrics(); return; }
    if (id === 'toast') {
      // A timer, not only CSS: with reduced motion there is no animation to hide it.
      clearTimeout(toastTimer);
      if (html) toastTimer = setTimeout(function () { el.innerHTML = ''; }, 4000);
    }
    paintClocks(el);
    paintProgress(el);
    watchPictures(el);
  }

  function isSeekBar(n) { return n.tagName === 'INPUT' && n.classList.contains('seek'); }

  function release() {
    if (!held) return;
    // Later: the bar's own `change` comes after the finger lifts.
    setTimeout(function () {
      held = null;
      var next = waiting;
      waiting = {};
      Object.keys(next).forEach(function (id) { renderRegion(id, next[id]); });
      paintProgress(doc);
    }, 0);
  }

  doc.addEventListener('pointerdown', function (e) { if (isSeekBar(e.target)) held = e.target; });
  // The focus ring is for a remote or a keyboard. Old Chromium also draws it after a tap.
  doc.addEventListener('keydown', function (e) { if (e.keyCode !== 229) doc.body.classList.add('is-keys'); }, true);
  doc.addEventListener('pointerdown', function () { doc.body.classList.remove('is-keys'); }, true);
  ['pointerup', 'touchend', 'touchcancel'].forEach(function (name) { doc.addEventListener(name, release); });
  // A touch that turns into a drag "cancels" the pointer while the finger is still down.
  doc.addEventListener('pointercancel', function (e) { if (e.pointerType !== 'touch') release(); });
  window.addEventListener('blur', release);

  doc.addEventListener('input', function (e) {
    if (!isSeekBar(e.target)) return;
    doc.documentElement.style.setProperty('--p', e.target.value / 1000);
    if (held === e.target) send('act\twake\t'); // the controls must not go away in the middle of a long drag
  });
  doc.addEventListener('change', function (e) {
    if (!isSeekBar(e.target)) return;
    if (place) place.at = e.target.value; // stay there until the core reports the new place
    act('seekto', e.target.value);
  });

  // Our own lyrics are on screen: YouTube's captions would show the same words underneath.
  var noCaptions = false;
  function dropCaptions() {
    if (!noCaptions || !playerReady) return;
    try { player.unloadModule('captions'); } catch (e) { /* this player has no captions module */ }
  }

  // ---- full screen

  var fullWanted = false, fullAsked = false; // the last command; a request the browser has not answered

  function fullElement() { return doc.fullscreenElement || doc.webkitFullscreenElement || null; }

  // Errors are ignored: a desktop cannot turn its screen, an iPhone has none of this.
  function quietly(fn) {
    try {
      var result = fn();
      if (result && result.catch) result.catch(noop);
    } catch (e) { /* unsupported */ }
  }

  function leaveFullscreen() {
    quietly(function () { return screen.orientation.unlock(); });
    var exit = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (exit && fullElement()) quietly(function () { return exit.call(doc); });
  }

  function lockLandscape() {
    if (fullWanted) quietly(function () { return screen.orientation.lock('landscape'); });
  }

  // Runs inside the tap that asked for it (act, pump, apply), which is what requestFullscreen wants.
  function setFull(on) {
    fullWanted = on;
    if (bridge) { if (bridge.fullscreen) bridge.fullscreen(on); return; } // older apps have no such method
    if (!on) { leaveFullscreen(); return; }
    var root = doc.documentElement;
    var request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) return; // the stylesheet does what it can
    if (fullElement()) { lockLandscape(); return; }
    fullAsked = true;
    try {
      var done = request.call(root);
      if (done && done.then) done.then(lockLandscape, function () { fullAsked = false; });
      else lockLandscape();
    } catch (e) { fullAsked = false; }
  }

  function onFullChange() {
    if (bridge) return;
    var real = !!fullElement(), asked = fullAsked;
    fullAsked = false;
    if (real && asked && !fullWanted) { leaveFullscreen(); return; } // switched off before it arrived
    if (real === fullWanted) return;
    fullWanted = real; // Escape or a system gesture
    if (!real) quietly(function () { return screen.orientation.unlock(); });
    send('full\t' + (real ? 1 : 0));
  }
  doc.addEventListener('fullscreenchange', onFullChange);
  doc.addEventListener('webkitfullscreenchange', onFullChange);

  var laterTimer = 0, saveFailed = false; // private mode or a full device: said once

  var COMMANDS = {
    html: renderRegion,
    progress: function (at, now, length) { place = { at: at, now: now, length: length }; paintProgress(doc); },
    text: function (id, text) { byId(id).textContent = text; },
    captions: function (on) { noCaptions = on === '0'; dropCaptions(); },
    cls: function (id, name, on) { byId(id).classList.toggle(name, on === '1'); if (/^(is-controls|is-tv|is-pip|is-guide|is-sheet|is-audio|is-full|lyrics-|l[fe]-)/.test(name)) fitLyrics(); },
    var: function (name, value) { if (name.indexOf('--') === 0) { doc.documentElement.style.setProperty(name, value); fitLyrics(); } },
    scroll: function (id, where) { scrollRegion(byId(id), where); },
    load: function (id, start) { loadVideo(id, parseFloat(start) || 0); },
    play: function () { playPause(true); },
    pause: function () { playPause(false); },
    seek: function (seconds) { seekTo(parseFloat(seconds) || 0); },
    fetch: function (id, url) { getUrl(id, url); },
    save: function (key, value) { try { localStorage.setItem('mymtv.' + key, value); } catch (e) { if (!saveFailed) { saveFailed = true; send('oops\tnosave'); } } },
    media: function (title, artist, playing) { setMedia(title, artist, playing === '1'); },
    watch: function (on) { if (bridge && bridge.watchMotion) bridge.watchMotion(on === '1'); },
    open: function (url) { if (!bridge && /^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener'); },
    full: function (on) { setFull(on === '1'); },
    later: function (ms) {
      clearTimeout(laterTimer);
      laterTimer = setTimeout(send, parseInt(ms, 10) || 0, 'later');
    }
  };

  // YouTube search, keys, song files and sharing live in import.js. The app starts without it.
  var imp = null;
  try {
    if (window.MyMTVImport) {
      imp = window.MyMTVImport(send, bridge);
      ['ytfind', 'ytinfo', 'goto', 'shareapp'].forEach(function (name) {
        if (imp.commands[name]) COMMANDS[name] = imp.commands[name];
      });
    }
  } catch (e) { console.warn('import.js', e); }

  // Text shared into the app. Safe to call before the core is ready: events queue.
  window.mymtvShare = function (text) { if (imp) imp.share(String(text)); };

  function apply(line) {
    if (!line) return;
    var f = line.split('\t').map(unescapeField);
    var name = f.shift();
    if (!Object.prototype.hasOwnProperty.call(COMMANDS, name)) { console.warn('unknown command', name); return; }
    try { COMMANDS[name].apply(null, f); } catch (e) { console.warn('command failed', name, e); }
  }

  // ---------------------------------------------------------------- YouTube

  var player = null, playerReady = false, apiState = 'none';
  var pending = null;          // { id, start, play } waiting for the player
  var deadTimer = 0, stallTimer = 0, apiTimer = 0, pollTimer = 0;
  var videoId = '', videoStart = 0, loadedAt = 0, reloaded = false;
  var loadedIds = {};          // every id asked for, to recognise late events of an earlier one
  var sawUnstarted = false;
  var generation = 0;          // callbacks of a discarded player are ignored

  function ensureApi() {
    if (apiState !== 'none') return;
    apiState = 'loading';
    var script = doc.createElement('script');
    function fail() {
      clearTimeout(apiTimer);
      apiState = 'none'; // a later load or power tries again
      window.YT = undefined; // else YouTube's loader thinks it is still loading and does nothing
      script.remove();
      send('yterror\t-1');
    }
    window.onYouTubeIframeAPIReady = function () {
      clearTimeout(apiTimer);
      apiState = 'ready';
      if (pending && !player) createPlayer();
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = fail;
    apiTimer = setTimeout(fail, 20000);
    doc.head.appendChild(script);
  }

  function clearLoadTimers() { clearTimeout(deadTimer); }

  // YouTube gives no documented sign that an advert is running, so a slow start gets 25 s
  // before the video counts as dead. A refused autoplay is reported at once by
  // onAutoplayBlocked; where that stays silent, "still unstarted" after the 25 s means the same.
  var START_LIMIT = 25000;

  function armLoadTimers() {
    clearLoadTimers();
    sawUnstarted = false;
    deadTimer = setTimeout(function () {
      if (!playerReady) dropPlayer(); // before send: the core answers with another load
      send(!bridge && sawUnstarted ? 'blocked' : 'yterror\t0');
    }, START_LIMIT);
  }

  // Buffering for 20 s: reload once at the same place, then give the video up.
  function armStall() {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(function () {
      if (navigator.onLine === false) { armStall(); return; } // wait for the network
      if (reloaded) { send('yterror\t0'); return; }
      reloaded = true;
      var at = player.getCurrentTime() || videoStart;
      armLoadTimers(); // in case the reload never gets as far as buffering
      player.loadVideoById({ videoId: videoId, startSeconds: at });
    }, 20000);
  }

  // True when the player is still talking about a video loaded before the current one.
  // getVideoUrl is the documented way to ask; when it names no id, the event passes.
  function playingId() {
    try {
      var found = /[?&]v=([\w-]{11})/.exec(player.getVideoUrl());
      return found ? found[1] : '';
    } catch (e) { return ''; }
  }

  function stale() {
    var id = playingId();
    return id !== '' && id !== videoId && loadedIds[id] === true;
  }

  // "ended" or an error that names no video, right after a load, is the previous one's.
  function leftover() {
    return stale() || (playingId() === '' && Date.now() - loadedAt < 1000);
  }

  // A player that never became ready cannot be reused: the next load makes a new one.
  function dropPlayer() {
    generation++;
    clearTimeout(stallTimer);
    try { player.destroy(); } catch (e) { /* half built */ }
    player = null;
    var old = doc.getElementById('player');
    if (old) old.parentNode.removeChild(old);
    var slot = doc.createElement('div');
    slot.id = 'player';
    doc.getElementById('stage').insertBefore(slot, doc.getElementById('shield'));
  }

  function createPlayer() {
    var mine = generation;
    armLoadTimers();
    player = new window.YT.Player('player', {
      host: 'https://www.youtube.com',
      width: '100%',
      height: '100%',
      playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0, disablekb: 1, origin: location.origin },
      events: {
        onReady: function () { if (mine !== generation) return; playerReady = true; startPending(); },
        onStateChange: function (e) { if (mine === generation) onState(e); },
        onApiChange: function () { if (mine === generation) dropCaptions(); },
        onAutoplayBlocked: function () {
          if (mine !== generation || stale()) return;
          clearLoadTimers();
          send('blocked');
        },
        onError: function (e) {
          if (mine !== generation || leftover()) return;
          clearTimeout(stallTimer);
          clearLoadTimers();
          stopPoll();
          send('yterror\t' + e.data);
        }
      }
    });
  }

  function startPending() {
    var p = pending;
    if (!p || dead) return;
    pending = null;
    var what = { videoId: p.id, startSeconds: p.start };
    if (p.play) { armLoadTimers(); player.loadVideoById(what); } else { clearLoadTimers(); player.cueVideoById(what); }
  }

  function loadVideo(id, start) {
    running = true;
    noCaptions = false;
    clearLoadTimers();
    stopPoll();
    clearTimeout(stallTimer);
    videoId = id;
    videoStart = start;
    loadedAt = Date.now();
    loadedIds[id] = true;
    reloaded = false;
    pending = { id: id, start: start, play: true };
    ensureApi(); // in app mode the first load comes without any tap
    if (playerReady) startPending();
    else if (player) armLoadTimers(); // still starting: keep watching it
    else if (apiState === 'ready') createPlayer();
  }

  function playPause(play) {
    running = play;
    if (!play) { clearLoadTimers(); clearTimeout(stallTimer); }
    if (pending) pending.play = play;
    else if (playerReady) { if (play) player.playVideo(); else player.pauseVideo(); }
  }

  function seekTo(seconds) {
    if (pending) pending.start = seconds;
    else if (playerReady) player.seekTo(seconds, true);
  }

  var running = false; // playing, or about to
  var STATES = { 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'cued' };

  function onState(e) {
    var code = e.data;
    if (code === 0 ? leftover() : stale()) return;
    clearTimeout(stallTimer);
    if (code === 3) armStall();
    if (code === -1 || code === 5) sawUnstarted = true;
    else clearLoadTimers();
    if (code === 1) { startPoll(); keepAwake(); dropCaptions(); } else stopPoll();
    if (code !== -1) running = code === 1 || code === 3;
    if (STATES[code]) send('state\t' + STATES[code]);
  }

  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () {
      if (stale()) return;
      var at = player.getCurrentTime(), length = player.getDuration();
      // the clock lets the core notice words that have run away from the player
      if (isFinite(at)) send('time\t' + Math.round(at * 1000) + '\t' + Math.round((length || 0) * 1000) + '\t' + Math.round(performance.now()));
    }, 200);
  }

  function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }

  // ---------------------------------------------------------------- platform

  // LRCLIB asks apps to identify themselves; browsers do not allow setting User-Agent.
  var LRCLIB_CLIENT = 'MyMTV (https://genestjanramirez.com/mymtv/)';

  function getUrl(id, url) {
    function reply(status, body) { send('fetched\t' + id + '\t' + status + '\t' + body); }
    var origin = '';
    try { origin = new URL(url).origin; } catch (e) { /* not a URL */ }
    if (origin !== 'https://lrclib.net' && origin !== 'https://sponsor.ajay.app') { setTimeout(reply, 0, 0, ''); return; }
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, 10000);
    // SponsorBlock gets no cookies, no referrer and no name of ours.
    var options = { signal: abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' };
    if (origin === 'https://lrclib.net') options = { signal: abort.signal, credentials: 'omit', headers: { 'Lrclib-Client': LRCLIB_CLIENT } };
    fetch(url, options).then(function (r) {
      return r.text().then(function (body) { return [r.status, body]; });
    }).then(function (r) {
      clearTimeout(timer);
      reply(r[0], r[1]);
    }, function () {
      clearTimeout(timer);
      reply(0, '');
    });
  }

  function setMedia(title, artist, playing) {
    if (bridge) { bridge.media(title, artist, playing); return; }
    var session = navigator.mediaSession;
    if (!session) return;
    if (window.MediaMetadata) session.metadata = new window.MediaMetadata({ title: title, artist: artist });
    session.playbackState = playing ? 'playing' : 'paused';
  }

  var wakeLock = null;
  function keepAwake() {
    if (wakeLock || !navigator.wakeLock || doc.visibilityState !== 'visible') return;
    wakeLock = true; // request in flight
    navigator.wakeLock.request('screen').then(function (lock) {
      wakeLock = lock;
      lock.addEventListener('release', function () { wakeLock = null; });
    }, function () { wakeLock = null; });
  }

  window.mymtvMedia = function (what) { send('media\t' + what); };
  // Only forwarded: the core decides whether anything changes while the car moves.
  window.mymtvMotion = function (moving) { send('motion\t' + (moving ? 1 : 0)); };
  window.mymtvPip = function (small) { send('pip\t' + (small ? 1 : 0)); };
  // Android's Back key: true means the app used it.
  window.mymtvBack = function () {
    var c = doc.body.classList;
    // Never while driving: Back then leaves the app.
    var open = ['is-guide', 'is-controls', 'is-sheet', 'is-audio', 'is-full'].some(function (name) { return c.contains(name); });
    if (dead || !open || c.contains('is-driving')) return false;
    send('act\tback\t');
    return true;
  };

  if (!bridge && navigator.mediaSession) {
    [['nexttrack', 'next'], ['previoustrack', 'prev'], ['play', 'play'], ['pause', 'pause']].forEach(function (pair) {
      try { navigator.mediaSession.setActionHandler(pair[0], function () {
        if (doc.visibilityState === 'hidden' && pair[1] !== 'pause') return; // not out of sight
        window.mymtvMedia(pair[1]);
      }); } catch (e) { /* unsupported */ }
    });
  }

  window.addEventListener('resize', fitLyrics);
  window.addEventListener('online', function () { send('online\t1'); });
  window.addEventListener('offline', function () { send('online\t0'); });
  // YouTube's rules: no playing out of sight. The Android app does this for itself (and has its small window).
  var pausedByHiding = false;
  function pauseWhenHidden() {
    if (bridge) return;
    if (doc.visibilityState === 'hidden') {
      if (pausedByHiding || !running) return;
      pausedByHiding = true;
      window.mymtvMedia('pause');
    } else if (pausedByHiding) {
      pausedByHiding = false;
      window.mymtvMedia('play');
    }
  }
  doc.addEventListener('visibilitychange', function () {
    pauseWhenHidden();
    checkForUpdate();
    if (pollTimer) keepAwake();
    release();
    tick(); // timers sleep in the background
    if (doc.visibilityState === 'visible') send('resync\t');
  });

  // ---------------------------------------------------------------- a new version (browser only)

  var registration = null, checkedAt = 0, updateTapped = false;

  // Only when an older build runs this page: the first install has nothing to replace.
  function offerUpdate(worker) {
    var bar = doc.getElementById('update');
    if (bar && worker && navigator.serviceWorker.controller) bar.hidden = false;
  }

  function watchWorker(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', function () { if (worker.state === 'installed') offerUpdate(worker); });
  }

  function watchUpdates() {
    checkedAt = Date.now(); // registering looks for a new build
    var workers = navigator.serviceWorker, reloading = false;
    workers.register('sw.js').then(function (made) {
      registration = made;
      offerUpdate(made.waiting); // downloaded during an earlier visit
      watchWorker(made.installing);
      made.addEventListener('updatefound', function () { watchWorker(made.installing); });
    }).catch(noop);
    workers.addEventListener('controllerchange', function () {
      // Also fires when the first worker takes the page over: only the tap reloads.
      if (!updateTapped || reloading) return;
      reloading = true;
      location.reload();
    });
    var button = doc.querySelector('#update button');
    if (button) button.addEventListener('click', function () {
      updateTapped = true;
      var next = registration && registration.waiting;
      if (next) next.postMessage('mymtv-update');
      else location.reload(); // another tab has already switched
    });
  }

  function checkForUpdate() {
    if (!registration || doc.visibilityState !== 'visible' || Date.now() - checkedAt < 3600000) return;
    checkedAt = Date.now();
    registration.update().catch(noop);
  }

  // ---------------------------------------------------------------- input

  function act(action, arg) {
    // Keys stay in the host: nothing about them ever reaches the core.
    if (action === 'setkey') return;
    if (action === 'delkey') { if (imp) imp.delKey(arg || ''); return; }
    if (action === 'power') ensureApi();
    if (action === 'openlist' && doc.getElementById('guide')) left = doc.getElementById('guide').scrollTop;
    send('act\t' + action + '\t' + (arg || ''));
  }

  // A list of songs picked as a file is read by import.js; the core hears nothing of the input.
  function isFileBox(n) { return n.tagName === 'INPUT' && n.type === 'file'; }
  doc.addEventListener('change', function (e) {
    var input = e.target;
    if (!isFileBox(input)) return;
    var file = input.files && input.files[0];
    // A refused file (too big, not text) is shared empty: the core then says no songs were found.
    if (file && imp && imp.readFile) imp.readFile(file).then(function (ok) { if (!ok) imp.share(''); });
    input.value = ''; // the same file can be chosen again
  });

  doc.addEventListener('click', function (e) {
    if (isFileBox(e.target)) {
      // An app from before 1.3.0 has no file window: the tap would do nothing.
      if (bridge && !bridge.open) { e.preventDefault(); send('oops\toldapp'); }
      return;
    }
    var el = e.target.closest && e.target.closest('[data-act]');
    // A form acts on submit, not when someone taps into it.
    if (el && el.tagName !== 'FORM') act(el.getAttribute('data-act'), el.getAttribute('data-arg'));
  });

  // D-pad (TV boxes): arrows walk the visible controls of whatever is open.
  function shown(n) {
    return n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
  }

  function openPanel() {
    var fatalBox = doc.getElementById('fatal'), boot = doc.getElementById('boot'), c = doc.body.classList;
    if (fatalBox) return fatalBox;
    if (boot && shown(boot)) return boot;
    if (c.contains('is-driving')) return null;
    if (c.contains('is-sheet')) return doc.getElementById('sheet');
    // Hidden controls are skipped by `shown`, so the whole page can be searched.
    var open = ['is-guide', 'is-audio', 'is-controls', 'is-paused'].some(function (name) { return c.contains(name); });
    return open ? doc.body : null;
  }

  function moveFocus(panel, key) {
    var from = doc.activeElement, next = null, best = Infinity;
    var page = doc.getElementById('guide');
    var fromRow = from && from.closest && from.closest('.shelf-row');
    var items = Array.prototype.filter.call(panel.querySelectorAll('button, a[href], input, textarea, [data-act]'), function (n) {
      // A form is not a place to stop: its box and button are.
      if (n.id === 'shield' || n.tagName === 'FORM' || n.disabled || !shown(n)) return false;
      // What another shelf has scrolled out of sight is not a place to jump to.
      var row = n.closest('.shelf-row');
      if (!row || row === fromRow) return true;
      var b = n.getBoundingClientRect(), box = row.getBoundingClientRect(), middle = b.left + b.width / 2;
      return middle > box.left && middle < box.right;
    });
    if (items.indexOf(from) < 0) {
      // Nothing is chosen, or the page under it changed: start in the page, not in the menu.
      next = page && items.filter(function (n) { return page.contains(n); })[0] || items[0];
    }
    else {
      var a = from.getBoundingClientRect();
      var across = key === 'arrowleft' || key === 'arrowright';
      var sign = key === 'arrowleft' || key === 'arrowup' ? -1 : 1;
      items.forEach(function (n) {
        var b = n.getBoundingClientRect();
        var dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
        var ahead = sign * (across ? dx : dy);
        var gap = across ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
        var score = ahead + 3 * gap + 0.3 * Math.abs(across ? dy : dx);
        // Its own row first; and something above or below is not to the side of it, or the other way round.
        // A shelf is one row, though each card sits in its own cell.
        var mate = fromRow ? n.closest('.shelf-row') === fromRow : n.parentNode === from.parentNode;
        // Past the end of a shelf is the menu or the column beside the page, never something else on the page.
        if (across && fromRow && !mate && page && page.contains(n)) return;
        if (across && !gap && mate) score -= 1e5;
        // Down a page goes on down it: what is still below the fold comes before the menu at the foot.
        if (!across && page && page.contains(from) && !page.contains(n)) score += 1e5;
        var level = across ? b.left < a.right - 1 && b.right > a.left + 1 : b.top < a.bottom - 1 && b.bottom > a.top + 1;
        var seek = across && isSeekBar(n); // reached from above or below: sideways would go on to skip the song
        if (n !== from && ahead > 1 && !(gap && level) && !seek && score < best) { best = score; next = n; }
      });
    }
    if (!next) return;
    if (next.tabIndex < 0) next.setAttribute('tabindex', '-1');
    next.focus(); // scrolls it into view
    reveal(next);
    send('act\twake\t'); // the buttons must not fade away under a remote control
  }

  // focus() leaves a card that only peeks in from the side where it is: bring the whole of it in.
  function reveal(n) {
    var row = n.closest('.shelf-row');
    if (!row) return;
    var box = row.getBoundingClientRect(), b = n.getBoundingClientRect();
    var pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    if (b.left >= box.left && b.right <= box.right - pad) return;
    var cell = n;
    while (cell.parentNode !== row) cell = cell.parentNode;
    row.scrollLeft += cell.getBoundingClientRect().left - box.left - pad; // to the start, where the row snaps
  }

  // Left and right on a focused seek bar: 2% a press.
  function nudge(bar, by) {
    bar.value = Number(bar.value) + by;
    bar.dispatchEvent(new Event('input', { bubbles: true }));
    bar.dispatchEvent(new Event('change', { bubbles: true }));
    send('act\twake\t');
  }

  var KEYS = { k: 'toggle', ' ': 'toggle', arrowleft: 'prev', arrowright: 'next', g: 'guide', escape: 'back', l: 'lyricscycle', f: 'full' };

  doc.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    var t = e.target, key = e.key.toLowerCase();
    var arrow = key.indexOf('arrow') === 0;
    var panel = arrow || key === 'enter' ? openPanel() : null;
    if (e.repeat && !(arrow && (panel || isSeekBar(t)))) return;
    var typing = t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable ||
      (t.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|file)$/.test(t.type));
    if (isSeekBar(t) && shown(t) && (key === 'arrowleft' || key === 'arrowright')) {
      e.preventDefault();
      nudge(t, key === 'arrowleft' ? -20 : 20);
      return;
    }
    // Up and down leave a text box; left and right move its cursor. A box with several lines
    // is left upwards from its very start and downwards from its very end.
    var area = t.tagName === 'TEXTAREA';
    var leaves = panel && ((key === 'arrowup' && (!area || t.selectionEnd === 0)) ||
      (key === 'arrowdown' && (!area || t.selectionStart === t.value.length)));
    if (typing && key !== 'escape' && !leaves) return;
    var power = key === 'enter' && doc.querySelector('#boot [data-act="power"]');
    if (power && shown(power) && !panel.contains(t)) { e.preventDefault(); power.click(); return; }
    if (panel && (arrow || !panel.contains(t))) { e.preventDefault(); moveFocus(panel, key); return; }
    // Nothing open: up, down or OK bring up the controls.
    if (key === 'arrowup' || key === 'arrowdown' || (key === 'enter' && !panel && (t === doc.body || !shown(t)))) {
      e.preventDefault();
      act('stage');
      return;
    }
    if (key === 'enter' || key === ' ') {
      // Buttons and inputs already turn these into clicks; so do links for Enter.
      if (t.tagName === 'BUTTON' || t.tagName === 'INPUT' || (t.tagName === 'A' && key === 'enter')) return;
      if (t.hasAttribute && t.hasAttribute('data-act')) { e.preventDefault(); t.click(); return; }
      if (key === 'enter') return;
    }
    if (!Object.prototype.hasOwnProperty.call(KEYS, key)) return;
    act(KEYS[key]);
    e.preventDefault();
  });

  var searchTimer = 0;
  function search(input) {
    clearTimeout(searchTimer);
    send('search\t' + input.value);
  }
  doc.addEventListener('input', function (e) {
    var input = e.target;
    if (input.id !== 'q') return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(search, 150, input);
  });
  doc.addEventListener('submit', function (e) {
    e.preventDefault(); // Enter in a form must not reload the page
    var form = e.target, input = form.querySelector(TEXT_BOX);
    if (!input) return;
    if (input.id === 'q') { search(input); return; }
    var text = input.value.trim(), action = form.getAttribute('data-act'), arg = form.getAttribute('data-arg');
    if (!text || !action) return;
    // A list of songs keeps its lines and tabs as they are.
    if (input.tagName === 'TEXTAREA') text = input.value;
    input.blur(); // done typing: the keyboard closes, and the next drawing starts with its own text
    if (action === 'setkey') {
      input.value = ''; // a key does not stay on screen
      if (imp && !imp.setKey(arg, text)) send('oops\tbadkey');
      return;
    }
    act(action, arg ? arg + '\t' + text : text);
  });

  // ---------------------------------------------------------------- boot

  function progress(text) {
    var el = doc.getElementById('boot-msg');
    if (el) el.textContent = text;
  }

  function loadCatalog() {
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, 60000);
    return fetch('catalog.gz', { signal: abort.signal }).then(function (r) {
      if (!r.ok) throw new Error('catalog.gz ' + r.status);
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { return new Uint8Array(b); });
      var reader = r.body.getReader(), parts = [], size = 0;
      return reader.read().then(function step(chunk) {
        if (!chunk.done) {
          parts.push(chunk.value);
          size += chunk.value.length;
          progress('Loading the videos... ' + Math.round(size / 1024) + ' KB');
          return reader.read().then(step);
        }
        var all = new Uint8Array(size), at = 0;
        parts.forEach(function (p) { all.set(p, at); at += p.length; });
        return all;
      });
    }).then(function (bytes) {
      clearTimeout(timer);
      if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new Error('catalog.gz is not gzip');
      return bytes;
    });
  }

  function bootEvent() {
    var lines = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key.indexOf('mymtv.') !== 0 || /[=\t\n]/.test(key)) continue;
        lines.push(key.slice(6) + '=' + escapeValue(localStorage.getItem(key) || ''));
      }
    } catch (e) { /* storage blocked: start fresh */ }
    return 'boot\t' + lines.join('\n');
  }

  function deviceKind() {
    if (!bridge) return 'web';
    try { return bridge.kind() === 'car' ? 'car' : 'phone'; } catch (e) { return 'phone'; }
  }

  function start() {
    progress('Starting...');
    tick();
    // Inside a promise, so a WebView without WebAssembly gets the message instead of a stuck start screen.
    Promise.resolve().then(loadCore).then(function (loaded) {
      core = loaded;
      var now = new Date();
      var cfg = [two(now.getMonth() + 1) + '-' + two(now.getDate()), now.getFullYear(),
        Math.floor(Math.random() * 4294967296), deviceKind()].join('\t');
      handle = withBytes(encoder.encode(cfg), core.mm_open);
      if (handle === null) throw new Error('mm_open failed');
      progress('Loading the videos...');
      return loadCatalog();
    }).then(function (bytes) {
      if (!withBytes(bytes, function (p, n) { return core.mm_catalog(handle, p, n); })) throw new Error('mm_catalog rejected the file');
      // boot goes first, then what import.js has to say, then anything raised while loading.
      var early = queue;
      queue = [bootEvent()];
      if (navigator.onLine === false) queue.push('online\t0');
      try { if (imp) imp.boot(); } catch (e) { console.warn('import.js', e); }
      queue = queue.concat(early);
      ready = true;
      pump();
      if (bridge && bridge.ready && !dead) bridge.ready();
    }).catch(function (e) {
      // The browser version tells the owner whether the car's WebView is too old.
      var chrome = /Chrome\/\d+/.exec(navigator.userAgent);
      fatal('MyMTV could not start. Check the internet connection, then reload.' + (chrome ? ' (' + chrome[0] + ')' : ''), e);
    });

    if (!bridge && navigator.serviceWorker) watchUpdates();
  }

  // The browser's Share menu opens ./?text=...&url=... (manifest share_target).
  function takeShared() {
    var params = new URLSearchParams(location.search);
    if (!params.has('text') && !params.has('url') && !params.has('title')) return;
    var text = params.get('text') || '', url = params.get('url') || '';
    ['text', 'url', 'title'].forEach(function (name) { params.delete(name); });
    var rest = params.toString();
    history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    if (url && text.indexOf(url) < 0) text = text ? text + '\n' + url : url;
    if (text) window.mymtvShare(text);
  }

  takeShared();
  start();
})();
