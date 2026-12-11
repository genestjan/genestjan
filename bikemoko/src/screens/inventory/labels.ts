// Printable labels with a real Code128 barcode of the item code (the product's sku).
// The barcode always encodes the item code, so parts with no manufacturer barcode become scannable.
// A manufacturer barcode on the product stays as it is and keeps scanning from the pack.
import CODE128AUTO from 'jsbarcode/bin/barcodes/CODE128/CODE128_AUTO.js';
import { money } from '@/domain/util';
import { printHtml } from '@/lib/print';
import type { Product } from '@/domain/types';

export type LabelSize = 'sheet' | 'sticker';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Code128 as an SVG string. Throws if the text cannot be encoded. Only the Code128 encoder is bundled, not all of JsBarcode. */
export function code128Svg(text: string, opts: { height?: number } = {}): string {
  const enc = new CODE128AUTO(text, {});
  if (!text || !enc.valid()) throw new Error('This text cannot be a barcode');
  const bits = enc.encode().data; // "1101100..." one character per bar width unit
  const h = opts.height ?? 60;
  let rects = '';
  for (let i = 0; i < bits.length; ) {
    if (bits[i] !== '1') {
      i++;
      continue;
    }
    let j = i;
    while (bits[j] === '1') j++;
    rects += `<rect x="${i}" y="0" width="${j - i}" height="${h}"/>`;
    i = j;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length} ${h}" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000">${rects}</svg>`;
}

/** HTML for one label. */
export function labelHtml(p: Product, shopName: string): string {
  let bars: string;
  try {
    bars = code128Svg(p.sku);
  } catch {
    // Blank or unusual characters cannot be drawn. Keep the rest of the sheet printable.
    bars = '<div class="x">Give this item a code</div>';
  }
  return `<div class="l"><div class="s">${esc(shopName)}</div><div class="n">${esc(p.name)}</div><div class="p">${esc(money(p.price))}</div><div class="bc">${bars}</div><div class="c">${esc(p.sku)}</div></div>`;
}

const STYLE: Record<LabelSize, string> = {
  // 3 labels per row on A4
  sheet: `@page{size:A4;margin:8mm}
    .g{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}
    .l{border:1px solid #000;padding:3mm;text-align:center;break-inside:avoid;overflow:hidden}
    .s{font-size:7pt;letter-spacing:.5px;text-transform:uppercase}
    .n{font-size:10pt;font-weight:600;margin:1mm 0;max-height:2.6em;overflow:hidden}
    .p{font-size:18pt;font-weight:700}
    .bc{margin:2mm 0 1mm;padding:0 2mm}.bc svg{width:100%;height:14mm}
    .x{font-size:8pt;font-style:italic;padding:3mm 0}
    .c{font-size:10pt;font-weight:600;letter-spacing:1px}`,
  // single 50 x 30 mm sticker per page
  sticker: `@page{size:50mm 30mm;margin:0}
    .l{width:50mm;height:30mm;padding:1.5mm 2mm;box-sizing:border-box;text-align:center;overflow:hidden;page-break-after:always;break-after:page}
    .l:last-child{break-after:auto;page-break-after:auto}
    .s{font-size:5pt;letter-spacing:.4px;text-transform:uppercase;line-height:1.1}
    .n{font-size:6.5pt;font-weight:600;line-height:1.1;height:1.1em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .p{font-size:11pt;font-weight:700;line-height:1.1}
    .bc{margin-top:.5mm;padding:0 1mm}.bc svg{width:100%;height:8mm}
    .x{font-size:6pt;font-style:italic}
    .c{font-size:6pt;font-weight:600;letter-spacing:.8px;line-height:1.1}`,
};

/** Full printable document for the labels. */
export function labelsDocument(items: { product: Product; copies: number }[], size: LabelSize, shopName: string): string {
  const cells = items.flatMap(({ product, copies }) => Array.from({ length: copies }, () => labelHtml(product, shopName))).join('');
  const body = size === 'sheet' ? `<div class="g">${cells}</div>` : cells;
  return `<!doctype html><meta charset="utf-8"><title>Labels</title><style>
    body{font-family:sans-serif;margin:0;color:#000}
    ${STYLE[size]}
  </style>${body}`;
}

/** Print the labels. `size` is the A4 sheet (3 per row) or a single 50x30mm sticker. Rejects with a readable error. */
export function printLabels(items: { product: Product; copies: number }[], size: LabelSize = 'sheet', shopName = 'Bikemoko') {
  return printHtml(labelsDocument(items, size, shopName), { pageSize: size === 'sheet' ? 'A4' : '50mm 30mm', title: 'Labels' });
}
