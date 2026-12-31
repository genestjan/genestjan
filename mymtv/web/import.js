// MyMTV host, import part: YouTube search, oEmbed, shared text and files, outside pages.
// The key stays here and in localStorage under mymtv-key.*; nothing in this file logs.
// Must run on Chromium 74: no optional chaining, no ??, no class fields.
window.MyMTVImport = function (send, bridge) {
  'use strict';

  var K_YOUTUBE = 'mymtv-key.youtube', K_QUOTA = 'mymtv-key.quota';
  var YT_API = 'https://www.googleapis.com/youtube/v3/';
  var KEY_FORM = /^[A-Za-z0-9_-]{20,100}$/;
  var DAILY_SEARCHES = 100, MAX_FILE = 2 * 1024 * 1024;

  var quota = null;     // copy of the ledger for when storage is blocked

  function read(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function write(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }
  function remove(key) { try { localStorage.removeItem(key); } catch (e) { /* blocked */ } }
  function readJson(key) { try { return JSON.parse(read(key)); } catch (e) { return null; } }

  function clean(s) { return String(s === undefined || s === null ? '' : s).replace(/[\t\r\n\u2028\u2029]+/g, ' '); }
  function event(fields) { return fields.map(clean).join('\t'); }

  // Ten seconds for the whole answer, body included. Rejects only when there is no answer.
  function request(url, options) {
    var abort = new AbortController();
    var timer = setTimeout(function () { abort.abort(); }, 10000);
    var all = Object.assign({ credentials: 'omit', signal: abort.signal }, options);
    return new Promise(function (resolve) { resolve(fetch(url, all)); }).then(function (r) {
      return r.text().then(function (text) {
        clearTimeout(timer);
        var json = null;
        try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
        return { status: r.status, json: json };
      });
    }).catch(function (e) { clearTimeout(timer); throw e; });
  }

  // ---------------------------------------------------------------- key

  function sendKeys() { send(event(['keys', read(K_YOUTUBE) ? 1 : 0])); }

  function setKey(which, value) {
    var text = String(value || '').trim();
    var ok = which === 'youtube' && KEY_FORM.test(text) && write(K_YOUTUBE, text);
    sendKeys();
    return ok;
  }

  function delKey(which) {
    if (which === 'youtube') remove(K_YOUTUBE);
    sendKeys();
  }

  // ---------------------------------------------------------------- YouTube search

  // Google's quota day turns over at midnight Pacific time.
  function pacificDay() {
    var parts = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(Date.now())).forEach(function (p) { parts[p.type] = p.value; });
    return parts.year + '-' + parts.month + '-' + parts.day;
  }

  function searchesToday() {
    var day = pacificDay(), saved = readJson(K_QUOTA) || quota;
    // Storage may refuse writes but still hold an older count.
    if (quota && quota.day === day && (!saved || saved.day !== day || saved.searches < quota.searches)) saved = quota;
    return saved && saved.day === day ? Number(saved.searches) || 0 : 0;
  }

  function setSearches(n) {
    quota = { day: pacificDay(), searches: n };
    write(K_QUOTA, JSON.stringify(quota));
  }

  function failure(r) {
    var error = (r.json && r.json.error) || {};
    var why = [error.message].concat((error.errors || []).map(function (e) { return e.reason; }),
      (error.details || []).map(function (d) { return d.reason; })).join(' ');
    if (r.status === 403 && /quotaExceeded|dailyLimitExceeded/.test(why)) return 'quota';
    // Too fast is not used up: tried again at the next start.
    if (r.status === 429 || /rateLimitExceeded|RATE_LIMIT_EXCEEDED/.test(why)) return 'offline';
    if (r.status === 403 || (r.status === 400 && /API key not valid|API_KEY_INVALID|keyInvalid|API key expired/.test(why))) return 'badkey';
    return 'offline';
  }

  var ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
  function decode(text) {
    return String(text || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, function (all, name) {
      if (name.charAt(0) !== '#') return ENTITIES[name.toLowerCase()];
      var code = name.charAt(1).toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    });
  }

  function seconds(duration) {
    var m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration || '');
    return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
  }

  function ytfind(req, query) {
    var key = read(K_YOUTUBE);
    function answer(status, hits) {
      var lines = [event(['ytfound', req, status, Math.max(0, DAILY_SEARCHES - searchesToday())])];
      (hits || []).forEach(function (h) { lines.push(event([h.id, h.channel, h.title, h.seconds])); });
      send(lines.join('\n'));
    }
    function fail(status) {
      if (status === 'quota') setSearches(DAILY_SEARCHES);
      answer(status);
    }
    function get(url) {
      return request(YT_API + url, { headers: { 'X-Goog-Api-Key': key } }).then(function (r) {
        if (r.status !== 200 || !r.json) throw failure(r);
        return r.json.items || [];
      });
    }
    var used = searchesToday(), status = !key ? 'nokey' : used >= DAILY_SEARCHES ? 'quota' : navigator.onLine === false ? 'offline' : '';
    if (status) { answer(status); return Promise.resolve(); }
    setSearches(used + 1); // taken before asking, so searches side by side cannot pass the limit
    return get('search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=5&q=' + encodeURIComponent(query || '')).then(function (items) {
      var found = items.filter(function (i) { return i.id && /^[\w-]{11}$/.test(i.id.videoId); });
      if (!found.length) { answer('ok'); return undefined; }
      return get('videos?part=contentDetails,status&id=' + found.map(function (i) { return i.id.videoId; }).join(',')).then(function (videos) {
        var byId = {};
        videos.forEach(function (v) { byId[v.id] = v; });
        answer('ok', found.map(function (i) {
          var v = byId[i.id.videoId];
          if (!v || !v.status || v.status.embeddable !== true || v.status.privacyStatus !== 'public' || v.status.madeForKids === true) return null;
          var s = i.snippet || {};
          return { id: v.id, channel: decode(s.channelTitle), title: decode(s.title), seconds: seconds(v.contentDetails && v.contentDetails.duration) };
        }).filter(Boolean));
      });
    }).catch(function (e) { fail(typeof e === 'string' ? e : 'offline'); });
  }

  function ytinfo(req, id) {
    function answer(status, title, channel) { send(event(['ytinfo', req, status, title || '', channel || ''])); }
    if (!/^[\w-]{11}$/.test(id || '')) { answer('gone'); return Promise.resolve(); }
    var url = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    return request(url).then(function (r) {
      if (r.status === 200 && r.json) answer('ok', r.json.title, r.json.author_name);
      else answer([400, 401, 403, 404].indexOf(r.status) >= 0 ? 'gone' : 'offline');
    }, function () { answer('offline'); });
  }

  // ---------------------------------------------------------------- outside pages, sharing

  var HOSTS = ['www.youtube.com', 'console.cloud.google.com', 'www.tunemymusic.com'];

  function goto(url) {
    var u;
    try { u = new URL(url); } catch (e) { return; }
    if (u.protocol !== 'https:' || u.username || u.password) return;
    var ours = u.host === 'genestjanramirez.com' && u.pathname.indexOf('/mymtv/') === 0;
    if (!ours && HOSTS.indexOf(u.host) < 0) return;
    if (bridge && typeof bridge.open === 'function') bridge.open(u.href);
    else if (bridge) send('oops\toldapp'); // an app from before 1.3.0 cannot open other pages
    else window.open(u.href, '_blank', 'noopener');
  }

  // The phone's own share menu, or our page with a button for each network.
  function shareapp(text) {
    if (bridge && typeof bridge.share === 'function') { bridge.share(text); return; }
    var page = 'https://genestjanramirez.com/mymtv/share.html';
    if (bridge || !navigator.share) { goto(page); return; }
    navigator.share({ title: 'MyMTV', text: text }).catch(function (e) {
      if (!e || e.name !== 'AbortError') goto(page);
    });
  }

  function share(text) {
    send('share\t' + String(text || '').slice(0, MAX_FILE));
    return Promise.resolve();
  }

  // A chosen file is read like shared text. Resolves false when it is refused.
  function readFile(file) {
    if (!file || file.size > MAX_FILE) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var reader = new FileReader(); // Blob.text() is newer than Chromium 74
      reader.onerror = function () { resolve(false); };
      reader.onload = function () {
        var bytes = new Uint8Array(reader.result), type = 'utf-8';
        if (bytes[0] === 0xff && bytes[1] === 0xfe) type = 'utf-16le';
        else if (bytes[0] === 0xfe && bytes[1] === 0xff) type = 'utf-16be';
        var text = new TextDecoder(type).decode(bytes); // drops the byte order mark
        // Not UTF-8 after all: an older Windows file.
        if (type === 'utf-8' && text.indexOf('\ufffd') >= 0) text = new TextDecoder('windows-1252').decode(bytes);
        // NUL means it is not text; checked after decoding because UTF-16 is full of zero bytes.
        if (text.indexOf('\u0000') >= 0) { resolve(false); return; }
        share(text);
        resolve(true);
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function boot() {
    // An earlier build kept sign-in data under these names: none of it may stay.
    ['', '-tokens', '-pkce'].forEach(function (end) { remove('mymtv-key.spotify' + end); });
    sendKeys();
    return Promise.resolve();
  }

  return {
    commands: { ytfind: ytfind, ytinfo: ytinfo, goto: goto, shareapp: shareapp },
    setKey: setKey,
    delKey: delKey,
    share: share,
    readFile: readFile,
    boot: boot
  };
};
