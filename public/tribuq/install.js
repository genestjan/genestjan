// The install page. Without this script the page still shows the steps for both kinds of phone.
const at = (id) => document.getElementById(id);
const { userAgent, maxTouchPoints } = navigator;
// An iPad asks for desktop pages and then says it is a Mac.
const ios =
  /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
const android = /Android/.test(userAgent);

// Somebody who has TribuQ from the browser and scans the code again can land here inside the app: on to the app
// itself. Not on Android: there it may be the way to the app file, so the page stays and has a way back.
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) {
  if (android) at('inside').hidden = false;
  else location.replace('app/');
}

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
  at('install').hidden = true;
  at('installed').hidden = false;
});

// Fetches the whole app now, so it opens at the courts even if it was never opened at home. Not on an
// iPhone: there the installed app has its own storage and fetches everything itself.
if (!ios) navigator.serviceWorker?.register('app/sw.js').catch(() => {});
