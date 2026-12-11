// Expense rollover and day keys. Run with TZ=Asia/Manila.
import { advanceDue, upcomingOutflows, forecast, billDueDate } from '@/domain/cashflow';
import { dayKey, fmtDay } from '@/screens/cashflow/helpers';
import { isOverdue } from '@/screens/purchasing/helpers';
import type { PlannedExpense } from '@/domain/types';

// How the Expenses drawer stores a picked date (Tabs.tsx:128): local noon.
const picked = (ymd: string) => new Date(`${ymd}T12:00:00`).toISOString();

describe('expense rollover (cashflow.ts advanceDue)', () => {
  it('TZ check', () => {
    expect(new Date('2026-12-01T00:00:00').getTimezoneOffset()).toBe(-480);
  });

  it('BUG-ROLL-1: monthly expense due Jan 31 rolls to Mar 3, skipping February', () => {
    const next = advanceDue({ frequency: 'monthly', nextDue: picked('2027-01-31') })!;
    expect(dayKey(next)).toBe('2027-02-28');
  });

  it('BUG-ROLL-2: drift is permanent: Jan 31 after 3 roll-forwards lands on May 3 (a whole month lost), not Apr 30', () => {
    let d = picked('2027-01-31');
    for (let i = 0; i < 3; i++) d = advanceDue({ frequency: 'monthly', nextDue: d })!;
    expect(dayKey(d)).toBe('2027-04-30');
  });

  it('BUG-ROLL-3: the forecast has no February rent at all when rent is due on the 31st', () => {
    const rent: PlannedExpense = { id: 'r', name: 'Rent', category: 'rent', amount: 1_500_000, frequency: 'monthly', nextDue: picked('2027-01-31'), accountId: 'cash', active: true };
    const now = new Date('2027-01-20T12:00:00').getTime();
    const outs = upcomingOutflows([], [rent], 70, now);
    expect(outs.map((o) => o.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('BUG-ROLL-4: Jan 29 and Jan 30 also skip February in a non-leap year', () => {
    expect([29, 30].map((d) => dayKey(advanceDue({ frequency: 'monthly', nextDue: picked(`2027-01-${d}`) })!))).toEqual(['2027-02-28', '2027-02-28']);
  });
});

describe('UTC day keys vs Manila days', () => {
  // 07:00 on Tuesday 1 Dec 2026 in General Santos.
  const sevenAm = new Date('2026-12-01T07:00:00').getTime();
  const nineAm = new Date('2026-12-01T09:00:00').getTime();

  it('BUG-TZ-1: before 08:00 the forecast day 0 is yesterday and an expense due today appears tomorrow', () => {
    const e: PlannedExpense = { id: 'e', name: 'Electricity', category: 'utilities', amount: 300_000, frequency: 'once', nextDue: picked('2026-12-01'), accountId: 'cash', active: true };
    const fc = forecast(1_000_000, upcomingOutflows([], [e], 30, sevenAm), 0, 30, 0, sevenAm);
    expect({ day0: fc.days[0].date, electricityOnDay0: fc.days[0].outflow }).toEqual({ day0: '2026-12-01', electricityOnDay0: 300_000 });
  });

  it('BUG-TZ-2: the new-expense default date (Tabs.tsx today()) is yesterday before 08:00', () => {
    expect(dayKey(sevenAm)).toBe('2026-12-01');
  });

  it('BUG-TZ-3: a cash-on-delivery bill received at 07:00 shows as overdue at 09:00 the same day', () => {
    const due = billDueDate('cash_on_delivery', new Date(sevenAm).toISOString(), new Date(sevenAm).toISOString());
    const overdueInBillsTab = dayKey(due) < dayKey(nineAm); // Tabs.tsx:37
    expect(overdueInBillsTab).toBe(false);
  });

  it('BUG-TZ-4: a net30 bill received at 07:00 Dec 1 is shown as due Dec 30 (should be Dec 31)', () => {
    const due = billDueDate('net30', new Date(sevenAm).toISOString(), new Date(sevenAm).toISOString());
    expect(fmtDay(due)).toBe(new Date('2026-12-31T12:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }));
  });

  it('BUG-TZ-5: a PO expected at 07:00 counts as overdue at 08:30 on the same Manila day', () => {
    // PO created 1 Dec 07:00 with lead 0 days: expected = now. At 07:30 same morning it must not be overdue.
    const po = { status: 'sent' as const, expectedDate: new Date(sevenAm).toISOString() };
    expect(isOverdue(po, new Date(new Date('2026-12-01T08:30:00').getTime()))).toBe(false);
  });
});
