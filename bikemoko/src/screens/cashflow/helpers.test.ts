import { describe, expect, it } from 'vitest';
import type { Account, Bill, Sale } from '@/domain/types';
import { buildForecast, filterBills, headline, mechanicOutflow, owedBySupplier, poDueDate, withPayment } from './helpers';

const NOW = Date.parse('2026-12-01T04:00:00Z');
const DAY = 86_400_000;
const acct = (id: Account['id'], b: number): Account => ({ id, name: id, openingBalance: b, openingDate: '2026-01-01T00:00:00Z' });
const bill = (o: Partial<Bill>): Bill => ({ id: 'b1', supplierId: 's1', poId: null, amount: 100_000, paid: 0, dueDate: '2026-12-10T04:00:00Z', status: 'open', notes: 'PO-1', createdAt: '2026-11-01T00:00:00Z', ...o });

describe('poDueDate', () => {
  it('is today for cash on order', () => expect(poDueDate('cash_on_order', 5, NOW).slice(0, 10)).toBe('2026-12-01'));
  it('is delivery day for cash on delivery', () => expect(poDueDate('cash_on_delivery', 5, NOW).slice(0, 10)).toBe('2026-12-06'));
  it('adds 30 or 60 days after delivery', () => {
    expect(poDueDate('net30', 5, NOW).slice(0, 10)).toBe('2027-01-05');
    expect(poDueDate('net60', 5, NOW).slice(0, 10)).toBe('2027-02-04');
  });
});

describe('mechanicOutflow', () => {
  const sale = { voided: false, labor: { mechanicId: 'm1', pct: 65, net: 100_000, mechanic: 65_000, shop: 35_000 } };
  it('is the unpaid share, on today', () => {
    const o = mechanicOutflow([sale], [{ refId: 'm1', amount: 15_000 }], NOW)!;
    expect(o.amount).toBe(50_000);
    expect(o.date).toBe('2026-12-01');
    expect(o.label).toBe('Mechanic labour shares');
  });
  it('is null when everyone is paid', () => expect(mechanicOutflow([sale], [{ refId: 'm1', amount: 65_000 }], NOW)).toBeNull());
});

describe('buildForecast and headline', () => {
  it('is fine when money covers the bills', () => {
    const r = buildForecast({ accounts: [acct('cash', 500_000)], sales: [] as Sale[], entries: [], bills: [bill({})], expenses: [], days: 30, buffer: 100_000, now: NOW });
    expect(r.total).toBe(500_000);
    expect(r.dailyIn).toBe(0);
    expect(headline(r.fc, 100_000, 30).tone).toBe('ok');
  });
  it('warns on the day the buffer is broken and lists what is due', () => {
    const r = buildForecast({ accounts: [acct('cash', 150_000)], sales: [], entries: [], bills: [bill({ amount: 100_000 })], expenses: [], days: 30, buffer: 100_000, now: NOW, supplierName: () => 'Acme' });
    const h = headline(r.fc, 100_000, 30);
    expect(h.tone).toBe('bad');
    expect(h.short).toBe(50_000);
    expect(h.title).toContain('short on');
    expect(h.due[0].label).toBe('Acme');
  });
  it('withPayment chains', () => {
    const r = buildForecast({ accounts: [acct('cash', 300_000)], sales: [], entries: [], bills: [], expenses: [], days: 10, buffer: 0, now: NOW });
    const a = withPayment(r.fc, new Date(NOW + 2 * DAY).toISOString(), 200_000, 0);
    const b = withPayment(a, new Date(NOW + 3 * DAY).toISOString(), 200_000, 0);
    expect(a.firstShort).toBeNull();
    expect(b.firstShort?.date).toBe('2026-12-04');
    expect(b.lowest?.balance).toBe(-100_000);
  });
});

describe('bills grouping', () => {
  const bills = [bill({ id: 'a', dueDate: '2026-12-20T00:00:00Z' }), bill({ id: 'b', status: 'paid', paid: 100_000 }), bill({ id: 'c', supplierId: 's2', status: 'partial', paid: 40_000, dueDate: '2026-12-05T00:00:00Z' })];
  it('filters and sorts by due date', () => {
    expect(filterBills(bills, 'all').map((b) => b.id)).toEqual(['c', 'b', 'a']);
    expect(filterBills(bills, 'open').map((b) => b.id)).toEqual(['a']);
  });
  it('sums what each supplier is owed', () => {
    const m = owedBySupplier(bills);
    expect(m.get('s1')).toBe(100_000);
    expect(m.get('s2')).toBe(60_000);
  });
});
