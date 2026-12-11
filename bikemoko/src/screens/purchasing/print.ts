import { printHtml as printPage } from '@/lib/print';

// Prints a small page. Used by pick-lists and purchase orders.
export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function printHtml(title: string, body: string) {
  return printPage(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font-family:system-ui,sans-serif;padding:24px;color:#000}
h1{font-size:20px;margin:0 0 4px}p{margin:2px 0 12px;color:#444}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{border-bottom:1px solid #bbb;padding:6px 4px;text-align:left}
.r{text-align:right}</style></head><body>${body}</body></html>`,
    { pageSize: 'A4', title },
  );
}
