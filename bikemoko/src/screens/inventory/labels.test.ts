import { describe, it, expect } from 'vitest';
import { code128Svg, labelsDocument } from './labels';
import type { Product } from '@/domain/types';

const p = { id: '1', sku: 'BRK-0012', barcode: '4801234567890', name: 'Brake <pads>', price: 25000 } as Product;

describe('labels', () => {
  it('draws a Code128 svg with bars for the text', () => {
    const svg = code128Svg('BRK-0012');
    expect(svg).toContain('<svg');
    expect((svg.match(/<rect|<path/g) ?? []).length).toBeGreaterThan(0);
  });
  it('encodes the item code and prints it under the bars, for both sizes', () => {
    for (const size of ['sheet', 'sticker'] as const) {
      const html = labelsDocument([{ product: p, copies: 2 }], size, 'Bikemoko');
      expect(html.match(/class="l"/g)).toHaveLength(2);
      expect(html).toContain('<div class="c">BRK-0012</div>');
      expect(html).toContain('Brake &lt;pads&gt;');
      expect(html).not.toContain('4801234567890');
    }
    expect(labelsDocument([{ product: p, copies: 1 }], 'sticker', 'X')).toContain('size:50mm 30mm');
    expect(labelsDocument([{ product: p, copies: 1 }], 'sheet', 'X')).toContain('repeat(3,1fr)');
  });
  it('still prints a label when the code cannot be drawn', () => {
    for (const sku of ['', 'BRK–0012']) {
      const html = labelsDocument([{ product: { ...p, sku }, copies: 1 }, { product: p, copies: 1 }], 'sheet', 'Bikemoko');
      expect(html.match(/class="l"/g)).toHaveLength(2);
      expect(html).toContain('Give this item a code');
    }
  });
});
