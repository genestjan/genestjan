// Used by the "not found" page of the website. A screen that belongs to one game or one session has no
// file on the server, so a reload there, before the offline copy is ready, ends on that page. The data
// is safe on the phone: go to the start of the app.
const app = new URL('app/', document.currentScript.src).pathname;
if (location.pathname.startsWith(app) && location.pathname !== app) location.replace(app);
