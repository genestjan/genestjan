// One way to print an HTML page from anywhere in the app.
//  - Android app (Capacitor): the system print dialog through a native print plugin (window.print does nothing in a WebView).
//  - Web and Windows app: a hidden iframe, so no pop-up is opened and no pop-up blocker can stop it.
import { Capacitor } from '@capacitor/core';

export interface PrintOptions {
  /** CSS `@page size`, e.g. 'A4', '50mm 30mm' or '80mm 200mm'. Used when the HTML has no `@page` rule of its own. */
  pageSize?: string;
  /** Document name shown in the system print dialog. */
  title?: string;
}

const withPageSize = (html: string, pageSize?: string) => {
  if (!pageSize || /@page/i.test(html)) return html;
  const style = `<style>@page{size:${pageSize};margin:8mm}</style>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + style) : style + html;
};

/** Print an HTML document. Resolves once the print dialog has been handed over; rejects with a readable error. */
export async function printHtml(html: string, opts: PrintOptions = {}): Promise<void> {
  const doc = withPageSize(html, opts.pageSize);
  if (Capacitor.isNativePlatform()) {
    const { Printer } = await import('@bcyesil/capacitor-plugin-printer');
    await Printer.print({ content: doc, name: opts.title ?? 'Bikemoko' });
    return;
  }
  await printInIframe(doc);
}

function printInIframe(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // Off screen but still laid out, because some browsers print an empty page from a display:none frame.
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none';
    let gone = false;
    const cleanup = () => {
      if (gone) return;
      gone = true;
      frame.remove();
    };
    frame.onload = async () => {
      const win = frame.contentWindow;
      if (!win) {
        cleanup();
        return reject(new Error('Could not open the print page'));
      }
      try {
        await win.document.fonts?.ready;
      } catch {
        /* printing without waiting for fonts is fine */
      }
      win.addEventListener('afterprint', cleanup);
      try {
        win.focus();
        win.print();
        resolve();
      } catch {
        cleanup();
        return reject(new Error('Could not start printing'));
      }
      // Some browsers never send afterprint. The page is long done by then.
      setTimeout(cleanup, 120_000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
