// Content-Security-Policy for the built app (web, Android and Windows). Added to index.html at build time only,
// so the Vite dev server (which injects inline scripts for hot reload) keeps working.
// Allows the app's own files, data: and blob: images (product photos, barcodes), and the shop's Supabase project
// over https (API) and wss (live updates). Nothing else can be loaded or contacted.

/** @param {string | undefined} supabaseUrl  @param {boolean} app  true for the Android/Windows build (files load from the device) */
export function buildCsp(supabaseUrl, app) {
  let cloud = [];
  if (supabaseUrl) {
    const u = new URL(supabaseUrl);
    cloud = [`https://${u.host}`, `wss://${u.host}`];
  }
  const self = app ? ["'self'", 'file:'] : ["'self'"];
  return [
    `default-src ${self.join(' ')}`,
    `script-src ${self.join(' ')}`,
    `style-src ${self.join(' ')} 'unsafe-inline'`, // React style={{...}} and the small inline style in index.html
    `img-src ${self.join(' ')} data: blob:`,
    `font-src ${self.join(' ')} data:`,
    `media-src ${self.join(' ')} blob:`,
    `connect-src ${[...self, ...cloud].join(' ')}`,
    `worker-src ${self.join(' ')} blob:`,
    `manifest-src ${self.join(' ')}`,
    `frame-src ${self.join(' ')} blob: data:`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

/** Vite plugin: puts the CSP meta tag first in <head> of the built index.html. */
export function cspPlugin(mode) {
  return {
    name: 'bikemoko-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const csp = buildCsp(process.env.VITE_SUPABASE_URL, mode === 'app');
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
  };
}
