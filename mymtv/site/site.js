(function () {
  'use strict';
  var PREFIX = 'mymtv.site.';
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.steps input'));

  function store(key, on) {
    try {
      if (on) localStorage.setItem(PREFIX + key, '1');
      else localStorage.removeItem(PREFIX + key);
    } catch (e) { /* private mode: ticks last until the page closes */ }
  }
  function stored(key) {
    try { return localStorage.getItem(PREFIX + key) === '1'; } catch (e) { return false; }
  }

  var parts = Array.prototype.map.call(document.querySelectorAll('.part'), function (part) {
    // Parts with two routes (Windows or Mac) get no count; extra help steps are not counted.
    var lists = part.querySelectorAll(':scope > .steps');
    if (lists.length !== 1) return null;
    var list = Array.prototype.slice.call(lists[0].querySelectorAll('input'));
    var out = document.createElement('span');
    out.className = 'count';
    part.querySelector('h2, h3').appendChild(out);
    return { list: list, out: out };
  }).filter(Boolean);

  function count() {
    parts.forEach(function (p) {
      var done = p.list.filter(function (b) { return b.checked; }).length;
      p.out.textContent = done + ' of ' + p.list.length + ' done';
    });
  }

  boxes.forEach(function (b) {
    b.checked = stored(b.id);
    b.addEventListener('change', function () { store(b.id, b.checked); count(); });
  });
  count();

  var clear = document.getElementById('clear');
  if (clear) {
    clear.hidden = false;
    clear.addEventListener('click', function () {
      boxes.forEach(function (b) { b.checked = false; store(b.id, false); });
      count();
    });
  }

  if (navigator.clipboard) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () {
        navigator.clipboard.writeText(btn.getAttribute('data-copy')).then(function () {
          btn.textContent = 'Copied';
        }, function () { btn.textContent = 'Could not copy, please type it'; });
      });
    });
  }

  // The phone's own share menu, where the browser has one.
  if (navigator.share) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-share]'), function (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () {
        navigator.share({
          title: 'MyMTV',
          text: 'I am watching music videos with videoke lyrics on MyMTV. It is free!',
          url: 'https://genestjanramirez.com/mymtv/'
        }).catch(function () { /* closed again */ });
      });
    });
  }

  // iPadOS says it is a Mac, but a Mac has no touch screen.
  if (document.getElementById('get-ios') && (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
    var ios = document.getElementById('get-ios');
    var android = document.getElementById('get-android');
    ios.classList.add('btn-main');
    android.classList.remove('btn-main');
    android.parentNode.insertBefore(ios, android);
  }

  // A Windows computer gets the Windows button first.
  if (document.getElementById('get-windows') && /Windows NT/.test(navigator.userAgent)) {
    var win = document.getElementById('get-windows');
    var apk = document.getElementById('get-android');
    win.classList.add('btn-main');
    apk.classList.remove('btn-main');
    apk.parentNode.insertBefore(win, apk);
  }

  // Hide a screenshot frame if its picture is not there.
  Array.prototype.forEach.call(document.querySelectorAll('.shot img'), function (img) {
    function hide() { img.parentNode.hidden = true; }
    img.addEventListener('error', hide);
    if (img.complete && !img.naturalWidth) hide();
  });

  fetch('release.json', { cache: 'no-cache' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (info) {
    if (!info || !info.version || !(info.bytes > 0)) return;
    var text = 'Android app version ' + info.version + ', ' + (info.bytes / 1048576).toFixed(1) + ' MB';
    var date = new Date(info.date);
    if (!isNaN(date)) text += ', ' + date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    var out = document.getElementById('release');
    if (!out) return;
    out.textContent = text;
    out.hidden = false;
  }).catch(function () { /* no release file: the line stays hidden */ });
}());
