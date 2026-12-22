// The install page. Without this script the page still shows the steps for both kinds of phone.
const at = (id) => document.getElementById(id);
const { userAgent, maxTouchPoints } = navigator;
// An iPad asks for desktop pages and then says it is a Mac.
const ios =
  /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
const android = /Android/.test(userAgent);

// Somebody who has TribuQ from the browser and scans the code again can land here inside the app: on to the app
// itself. Not on Android: there it may be the way to the app file, so the page stays and has a way back.
const inside = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (inside && android) at('inside').hidden = false;
else if (inside) location.replace('app/');

// Counts visits and installs with GoatCounter: no cookies, nothing about the person, and no script of theirs (this
// address also holds the storage of other apps). The page's own security rule holds the address of the counter,
// and without one nothing is counted. Our own test browsers are not counted either (DECISIONS 36).
const counter = /https:\/\/[\w-]+\.goatcounter\.com/.exec(
  document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,
)?.[0];
function count(what, more) {
  if (!counter || navigator.webdriver) return;
  try {
    // Loading the page again is not another visit.
    if (sessionStorage.getItem(`counted ${what}`)) return;
    sessionStorage.setItem(`counted ${what}`, '1');
    navigator.sendBeacon(`${counter}/count?${new URLSearchParams({ p: what, ...more })}`);
  } catch {
    // Counting never gets in the way of installing.
  }
}
if (android || !inside) {
  // Of the address only the two labels that a link of ours can carry, never what Facebook adds to it.
  const labels = new URLSearchParams();
  for (const [name, value] of new URLSearchParams(location.search)) {
    if (name === 'utm_campaign' || name === 'utm_source') labels.set(name, value);
  }
  count('/tribuq/', { t: 'Install page', r: document.referrer, q: labels, s: screen.width });
}
document
  .querySelector('a[href$=".apk"]')
  .addEventListener('click', () => count('Android download', { e: true }));
document
  .querySelector('.note a[href="app/"]')
  .addEventListener('click', () => count('Used in the browser', { e: true }));

if (ios || android) {
  const [yours, other] = ios ? ['iphone', 'android'] : ['android', 'iphone'];
  at(yours).classList.add('yours');
  at(yours).after(at(other));
}
// On Android the file comes first, so Chrome's own way to install moves to its place below.
if (android) at('chrome').querySelector('summary').after(at('install'));
// Browsers inside other apps cannot install anything.
at('in-app').hidden = !/FBAN|FBAV|FB_IAB|Instagram|; wv\)/.test(userAgent);

let offer = null;
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  offer = event;
  at('install').hidden = false;
});
at('install').addEventListener('click', async () => {
  const asked = offer;
  // The browser allows one question per offer. It makes a new one after a "no".
  offer = null;
  at('install').hidden = true;
  await asked?.prompt();
});
addEventListener('appinstalled', () => {
  count('Installed from Chrome', { e: true });
  at('install').hidden = true;
  at('installed').hidden = false;
});

// Fetches the whole app now, so it opens at the courts even if it was never opened at home. Not on an
// iPhone: there the installed app has its own storage and fetches everything itself.
if (!ios) navigator.serviceWorker?.register('app/sw.js').catch(() => {});
