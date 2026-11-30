import { describe, it, expect } from 'vitest';
import { laborShare, mechanicBalances } from './labor';
import { categoryPrefix, nextItemCode } from './itemcode';
import { balances, billDueDate, forecast, impactOf, salesInflows, upcomingOutflows, avgDailyIn, advanceDue } from './cashflow';
import type { Sale, Bill, PlannedExpense, Account } from './types';

const L = (kind: 'labor' | 'part', unitPrice: number, qty = 1) => ({ kind, unitPrice, qty });

describe('labour split', () => {
  it('65/35 on labour only', () => {
    expect(laborShare([L('labor', 100000), L('part', 50000)], 0, 'm1', 65)).toEqual({ mechanicId: 'm1', pct: 65, net: 100000, mechanic: 65000, shop: 35000 });
  });
  it('100/0 gives the mechanic everything', () => {
    expect(laborShare([L('labor', 100000)], 0, 'm1', 100)).toMatchObject({ mechanic: 100000, shop: 0 });
  });
  it('discount is shared across parts and labour, then split', () => {
    // ₱1,000 labour + ₱1,000 parts, ₱200 off: labour carries ₱100 of it -> net ₱900, mechanic 65% = ₱585
    expect(laborShare([L('labor', 100000), L('part', 100000)], 20000, 'm1', 65)).toMatchObject({ net: 90000, mechanic: 58500, shop: 31500 });
  });
  it('no mechanic or no labour means no split', () => {
    expect(laborShare([L('labor', 100000)], 0, null, 65)).toBeNull();
    expect(laborShare([L('part', 100000)], 0, 'm1', 65)).toBeNull();
  });
  it('balances: earned minus paid, voided sales ignored', () => {
    const b = mechanicBalances(
      [{ voided: false, labor: { mechanicId: 'm1', pct: 65, net: 1000, mechanic: 650, shop: 350 } }, { voided: true, labor: { mechanicId: 'm1', pct: 65, net: 1000, mechanic: 650, shop: 350 } }],
      [{ refId: 'm1', amount: 200 }],
    );
    expect(b.get('m1')).toEqual({ earned: 650, paid: 200, due: 450 });
  });
});

describe('item codes', () => {
  it('uses category prefixes', () => {
    expect(categoryPrefix('Brakes')).toBe('BRK');
    expect(categoryPrefix('Tyres & Tubes')).toBe('TYR');
    expect(categoryPrefix('Grips')).toBe('GRI');
    expect(categoryPrefix('')).toBe('GEN');
  });
  it('picks the next free number', () => {
    expect(nextItemCode('Brakes', [])).toBe('BRK-0001');
    expect(nextItemCode('Brakes', ['BRK-0001', 'brk-0007', 'TYR-0009'])).toBe('BRK-0008');
  });
});

const sale = (o: Partial<Sale>): Sale => ({ id: 's', receiptNo: 'R', lines: [], payments: [], subtotal: 0, discount: 0, total: 0, change: 0, workOrderId: null, customerId: null, staffId: null, shiftId: null, voided: false, createdAt: '2026-12-01T03:00:00.000Z', labor: null, ...o });

describe('cash flow', () => {
  it('sales money in: change comes off cash, deposits skipped, voids skipped', () => {
    const rows = salesInflows([
      sale({ payments: [{ method: 'cash', amount: 100000, ref: '' }], change: 20000 }),
      sale({ workOrderId: 'w', payments: [{ method: 'cash', amount: 5000, ref: 'Deposit' }, { method: 'gcash', amount: 30000, ref: 'x' }] }),
      sale({ voided: true, payments: [{ method: 'cash', amount: 99999, ref: '' }] }),
    ]);
    expect(rows.map((r) => [r.accountId, r.amount])).toEqual([['cash', 80000], ['gcash', 30000]]);
  });
  it('balances add opening, sales and entries', () => {
    const acc: Account[] = [{ id: 'cash', name: 'Cash', openingBalance: 1000, openingDate: '2026-01-01' }];
    const b = balances(acc, [sale({ payments: [{ method: 'cash', amount: 500, ref: '' }] })], [
      { id: 'e', date: '2026-12-02', direction: 'out', accountId: 'cash', amount: 300, category: 'utilities', refType: 'expense', refId: null, note: '', staffId: null },
    ]);
    expect(b.cash).toBe(1200);
  });
  it('bill due dates follow terms', () => {
    expect(billDueDate('cash_on_order', '2026-12-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z')).toBe('2026-12-01T00:00:00.000Z');
    expect(billDueDate('cash_on_delivery', '2026-12-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z')).toBe('2026-12-05T00:00:00.000Z');
    expect(billDueDate('net30', '2026-12-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z').slice(0, 10)).toBe('2027-01-04');
  });
  it('monthly expenses roll forward', () => {
    expect(advanceDue({ frequency: 'monthly', nextDue: '2026-12-15T00:00:00.000Z' })!.slice(0, 7)).toBe('2027-01');
    expect(advanceDue({ frequency: 'once', nextDue: '2026-12-15T00:00:00.000Z' })).toBeNull();
  });
  it('forecast finds the first short day and the impact of a new PO', () => {
    const now = new Date('2026-12-01T04:00:00.000Z').getTime();
    const bills: Bill[] = [{ id: 'b', supplierId: 's', poId: null, amount: 50000, paid: 0, dueDate: '2026-12-05T04:00:00.000Z', status: 'open', notes: '', createdAt: '' }];
    const exp: PlannedExpense[] = [{ id: 'x', name: 'Electricity', category: 'utilities', amount: 20000, frequency: 'monthly', nextDue: '2026-12-10T04:00:00.000Z', accountId: 'cash', active: true }];
    const outs = upcomingOutflows(bills, exp, 30, now);
    expect(outs.map((o) => o.date)).toEqual(['2026-12-05', '2026-12-10']);
    const f = forecast(60000, outs, 0, 30, 0, now);
    expect(f.firstShort?.date).toBe('2026-12-10');
    expect(f.lowest?.balance).toBe(-10000);
    expect(f.estimated).toBe(false);
    const hit = impactOf(forecast(100000, outs, 0, 30, 0, now), '2026-12-03', 40000);
    expect(hit.firstShort).toEqual({ date: '2026-12-10', short: 10000 });
  });
  it('average daily money in is 0 with no history', () => {
    expect(avgDailyIn([], 30)).toBe(0);
  });
});
