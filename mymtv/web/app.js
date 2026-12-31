// MyMTV host. All logic and markup live in mymtv.wasm; see ../CONTRACT.md.
// Must run on Chromium 74: no optional chaining, no ??, no class fields.
(function () {
  'use strict';

  var bridge = window.MyMTVHost || null;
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

  function setHtml(el, html) {
    var a = doc.activeElement;
    // #lyrics is animated by inline delays from the core: apply at once, touch nothing else.
    if (el.id === 'lyrics' || !a || a === el || !el.contains(a)) { el.innerHTML = html; return; }
    var isSearch = a.id === 'q';
    var value = a.value, from = a.selectionStart, to = a.selectionEnd;
    var act = a.getAttribute('data-act'), arg = a.getAttribute('data-arg');
    var index = act === null ? 0 : sameAct(el, act, arg).indexOf(a);
    el.innerHTML = html;
    var next = isSearch ? el.querySelector('#q') : act === null ? null : sameAct(el, act, arg)[index];
    if (!next) return;
    if (isSearch) next.value = value; // the user may have typed past what the core last saw
    next.focus({ preventScroll: true });
    if (isSearch && from !== null) next.setSelectionRange(from, to);
  }

  function scrollRegion(el, where) {
    if (where === 'top') { el.scrollTop = 0; el.scrollLeft = 0; return; }
    var child = where.indexOf('into:') === 0 && doc.getElementById(where.slice(5));
    if (!child) return;
    // Not scrollIntoView: that would also scroll the page behind the region.
    var box = el.getBoundingClientRect(), c = child.getBoundingClientRect();
    el.scrollTop += c.top - box.top - (box.height - c.height) / 2;
    el.scrollLeft += c.left - box.left - (box.width - c.width) / 2;
  }

  // Our own lyrics are on screen: YouTube's captions would show the same words underneath.
  var noCaptions = false;
  function dropCaptions() {
    if (!noCaptions || !playerReady) return;
    try { player.unloadModule('captions'); } catch (e) { /* this player has no captions module */ }
  }

  var COMMANDS = {
    html: function (id, html) { setHtml(byId(id), html); },
    text: function (id, text) { byId(id).textContent = text; },
    captions: function (on) { noCaptions = on === '0'; dropCaptions(); },
    cls: function (id, name, on) { byId(id).classList.toggle(name, on === '1'); },
    var: function (name, value) { if (name.indexOf('--') === 0) doc.documentElement.style.setProperty(name, value); },
    scroll: function (id, where) { scrollRegion(byId(id), where); },
    load: function (id, start) { loadVideo(id, parseFloat(start) || 0); },
    play: function () { playPause(true); },
    pause: function () { playPause(false); },
    seek: function (seconds) { seekTo(parseFloat(seconds) || 0); },
    fetch: function (id, url) { getUrl(id, url); },
    save: function (key, value) { try { localStorage.setItem('mymtv.' + key, value); } catch (e) { /* private mode or full */ } },
    media: function (title, artist, playing) { setMedia(title, artist, playing === '1'); },
    watch: function (on) { if (bridge && bridge.watchMotion) bridge.watchMotion(on === '1'); },
    open: function (url) { if (!bridge && /^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener'); }
  };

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
  var deadTimer = 0, blockedTimer = 0, apiTimer = 0, pollTimer = 0;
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

  function clearLoadTimers() {
    clearTimeout(deadTimer);
    clearTimeout(blockedTimer);
  }

  function armLoadTimers() {
    clearLoadTimers();
    sawUnstarted = false;
    deadTimer = setTimeout(function () {
      clearLoadTimers();
      if (!playerReady) dropPlayer(); // before send: the core answers with another load
      // Seen "unstarted" late on a slow link: in a browser that is autoplay refused, not a dead video.
      send(!bridge && sawUnstarted ? 'blocked' : 'yterror\t0');
    }, 12000);
    if (bridge) return; // the app's WebView allows autoplay
    blockedTimer = setTimeout(function () {
      if (!sawUnstarted) return;
      clearLoadTimers();
      send('blocked');
    }, 4000);
  }

  // A player that never became ready cannot be reused: the next load makes a new one.
  function dropPlayer() {
    generation++;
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
        onError: function (e) {
          if (mine !== generation) return;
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
    noCaptions = false;
    clearLoadTimers();
    stopPoll();
    pending = { id: id, start: start, play: true };
    ensureApi(); // in app mode the first load comes without any tap
    if (playerReady) startPending();
    else if (player) armLoadTimers(); // still starting: keep watching it
    else if (apiState === 'ready') createPlayer();
  }

  function playPause(play) {
    if (!play) clearLoadTimers();
    if (pending) pending.play = play;
    else if (playerReady) { if (play) player.playVideo(); else player.pauseVideo(); }
  }

  function seekTo(seconds) {
    if (pending) pending.start = seconds;
    else if (playerReady) player.seekTo(seconds, true);
  }

  var STATES = { 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'cued' };

  function onState(e) {
    var code = e.data;
    if (code === -1 || code === 5) sawUnstarted = true;
    else clearLoadTimers();
    if (code === 1) { startPoll(); keepAwake(); dropCaptions(); } else stopPoll();
    if (STATES[code]) send('state\t' + STATES[code]);
  }

  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () {
      var at = player.getCurrentTime(), length = player.getDuration();
      if (isFinite(at)) send('time\t' + Math.round(at * 1000) + '\t' + Math.round((length || 0) * 1000));
    }, 200);
  }

  function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }

  // ---------------------------------------------------------------- platform

  // LRCLIB asks apps to identify themselves; browsers do not allow setting User-Agent.
  var LRCLIB_CLIENT = 'MyMTV (https://genestjanramirez.com/mymtv/)';

  function getUrl(id, url) {
    function reply(status, body) { send('fetched\t' + id + '\t' + status + '\t' + body); }
    var allowed = false;
    try { allowed = new URL(url).origin === 'https://lrclib.net'; } catch (e) { /* not a URL */ }
    if (!allowed) { setTimeout(reply, 0, 0, ''); return; }
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, 10000);
    fetch(url, { signal: abort.signal, credentials: 'omit', headers: { 'Lrclib-Client': LRCLIB_CLIENT } }).then(function (r) {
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
    if (dead || !(c.contains('is-guide') || c.contains('is-controls') || c.contains('is-driving'))) return false;
    send('act\tback\t');
    return true;
  };

  if (!bridge && navigator.mediaSession) {
    [['nexttrack', 'next'], ['previoustrack', 'prev'], ['play', 'play'], ['pause', 'pause']].forEach(function (pair) {
      try { navigator.mediaSession.setActionHandler(pair[0], function () { window.mymtvMedia(pair[1]); }); } catch (e) { /* unsupported */ }
    });
  }

  window.addEventListener('online', function () { send('online\t1'); });
  window.addEventListener('offline', function () { send('online\t0'); });
  // Playback is never stopped when hidden; only the wake lock needs asking for again.
  doc.addEventListener('visibilitychange', function () { if (pollTimer) keepAwake(); });

  // ---------------------------------------------------------------- input

  function act(action, arg) {
    if (action === 'power') ensureApi();
    send('act\t' + action + '\t' + (arg || ''));
  }

  doc.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-act]');
    if (el) act(el.getAttribute('data-act'), el.getAttribute('data-arg'));
  });

  // D-pad (TV boxes): arrows walk the visible controls of whatever is open.
  function shown(n) {
    return n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
  }

  function openPanel() {
    var fatalBox = doc.getElementById('fatal'), boot = doc.getElementById('boot'), c = doc.body.classList;
    if (fatalBox) return fatalBox;
    if (boot && shown(boot)) return boot;
    if (c.contains('is-driving')) return doc.getElementById('cover');
    if (c.contains('is-guide')) return doc.body;
    if (c.contains('is-controls') || c.contains('is-paused')) return doc.getElementById('osd');
    return null;
  }

  function moveFocus(panel, key) {
    var items = Array.prototype.filter.call(panel.querySelectorAll('button, a[href], input, [data-act]'), function (n) {
      return n.id !== 'shield' && !n.disabled && shown(n);
    });
    var from = doc.activeElement, next = null, best = Infinity;
    if (items.indexOf(from) < 0) next = items[0];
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
        if (n !== from && ahead > 1 && score < best) { best = score; next = n; }
      });
    }
    if (!next) return;
    if (next.tabIndex < 0) next.setAttribute('tabindex', '-1');
    next.focus(); // scrolls it into view
    send('act\twake\t'); // the buttons must not fade away under a remote control
  }

  var KEYS = { k: 'toggle', ' ': 'toggle', arrowleft: 'prev', arrowright: 'next', g: 'guide', escape: 'back', l: 'lyricscycle' };

  doc.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    var t = e.target, key = e.key.toLowerCase();
    var arrow = key.indexOf('arrow') === 0;
    var panel = arrow || key === 'enter' ? openPanel() : null;
    if (e.repeat && !(arrow && panel)) return;
    var typing = t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable ||
      (t.tagName === 'INPUT' && !/^(button|submit|checkbox|radio)$/.test(t.type));
    // Up and down leave the search box; left and right move its cursor.
    if (typing && key !== 'escape' && !(panel && (key === 'arrowup' || key === 'arrowdown'))) return;
    if (arrow && panel) { e.preventDefault(); moveFocus(panel, key); return; }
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
    if (key === 'f') {
      if (bridge) return;
      if (doc.fullscreenElement) doc.exitFullscreen();
      else if (doc.documentElement.requestFullscreen) doc.documentElement.requestFullscreen().catch(noop);
    } else if (Object.prototype.hasOwnProperty.call(KEYS, key)) act(KEYS[key]);
    else return;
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
    e.preventDefault(); // Enter in a search form must not reload the page
    var input = e.target.querySelector('#q');
    if (input) search(input);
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

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function deviceKind() {
    if (!bridge) return 'web';
    try { return bridge.kind() === 'car' ? 'car' : 'phone'; } catch (e) { return 'phone'; }
  }

  function start() {
    progress('Starting...');
    loadCore().then(function (loaded) {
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
      // boot goes first, ahead of anything raised while loading.
      var first = [bootEvent()];
      if (navigator.onLine === false) first.push('online\t0');
      queue = first.concat(queue);
      ready = true;
      pump();
      if (bridge && bridge.ready && !dead) bridge.ready();
    }).catch(function (e) {
      // The browser version tells the owner whether the car's WebView is too old.
      var chrome = /Chrome\/\d+/.exec(navigator.userAgent);
      fatal('MyMTV could not start. Check the internet connection, then reload.' + (chrome ? ' (' + chrome[0] + ')' : ''), e);
    });

    if (!bridge && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(noop);
  }

  start();
})();
