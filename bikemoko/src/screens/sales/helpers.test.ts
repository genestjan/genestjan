import { describe, expect, it } from 'vitest';
import { matchSale, reviewItems, sinceFor } from './helpers';
import type { Product, Sale, StockLevel } from '@/domain/types';

const sale = (o: Partial<Sale>): Sale => ({
  id: 'x', receiptNo: 'R-PC1-000012', lines: [], payments: [], subtotal: 0, discount: 0, total: 0, change: 0, workOrderId: null,
  customerId: null, staffId: null, shiftId: null, voided: false, createdAt: '2026-11-30T02:00:00.000Z', labor: null, ...o,
});

describe('matchSale', () => {
  it('finds by receipt number (dashes and spaces ignored), customer name or phone', () => {
    const s = sale({});
    expect(matchSale(s, '')).toBe(true);
    expect(matchSale(s, 'pc1 000012')).toBe(true);
    expect(matchSale(s, '12')).toBe(true);
    expect(matchSale(s, 'maria')).toBe(false);
    expect(matchSale(s, 'maria', { name: 'Maria Santos', phone: '0917-555-1234' })).toBe(true);
    expect(matchSale(s, '09175551234', { name: 'Maria Santos', phone: '0917-555-1234' })).toBe(true);
  });
});

describe('sinceFor', () => {
  it('starts at midnight in Manila', () => {
    const now = new Date('2026-11-30T20:00:00+08:00').getTime();
    expect(sinceFor('today', now)).toBe('2026-11-29T16:00:00.000Z');
    expect(sinceFor('7d', now)).toBe('2026-11-23T16:00:00.000Z');
    expect(sinceFor('all', now)).toBe('');
  });
});

describe('reviewItems', () => {
  const products = new Map<string, Product>([['p1', { id: 'p1', name: 'Chain' } as Product]]);
  const lvl = (q: number): StockLevel => ({ id: 'p1:STORE', productId: 'p1', location: 'STORE', quantity: q, reserved: 0, reorderPoint: 0, bin: '' });
  const line = { productId: 'p1', name: 'Chain', qty: 1, unitPrice: 100, serial: '', kind: 'part' as const };

  it('lists cloud flags, the newest sale of an item now below zero, and refused changes; checked ones drop off', () => {
    const items = reviewItems(
      [
        sale({ id: 'a', receiptNo: 'R-1', reviewStock: true, reviewNote: 'stock of Chain went below zero', lines: [line] }),
        sale({ id: 'b', receiptNo: 'R-2', reviewStock: true, reviewedAt: '2026-11-30T03:00:00Z' }),
        sale({ id: 'c', receiptNo: 'R-3', lines: [line], createdAt: '2026-11-30T01:00:00.000Z' }),
        sale({ id: 'd', receiptNo: 'R-4', lines: [line], createdAt: '2026-11-30T04:00:00.000Z' }),
      ],
      [lvl(-2)],
      products,
      [
        { id: 7, action: 'void_sale', payload: {}, createdAt: '2026-11-30T05:00:00.000Z', syncedAt: null, error: 'The owner PIN is missing or not right' },
        { id: 8, action: 'record_sale', payload: { sale: { receiptNo: 'R-9' } }, createdAt: '2026-11-30T05:00:00.000Z', syncedAt: null, error: 'x', reviewedAt: '2026-11-30T06:00:00Z' },
        { id: 9, action: 'record_sale', payload: {}, createdAt: '2026-11-30T05:00:00.000Z', syncedAt: null, error: null },
      ],
    );
    expect(items.map((i) => [i.kind, i.title])).toEqual([
      ['parked', 'Void was not saved in the cloud'],
      ['oversold', 'R-4'],
      ['cloud', 'R-1'],
    ]);
    expect(items[0].reason).toMatch(/owner PIN/);
    expect(items[1]).toMatchObject({ saleId: 'd', productIds: ['p1'], reason: 'Stock of Chain is below zero (-2)' });
  });

  it('nothing to review when stock is fine and nothing is flagged', () => {
    expect(reviewItems([sale({ lines: [line] })], [lvl(3)], products, [])).toEqual([]);
  });
});
