// Cash flow: where the money is today, and whether the shop will be short when bills fall due.
import { addMonthKeepingDay, dayKey } from './dates';
import type { Account, AccountId, Bill, CashEntry, Centavos, PayMethod, Payment, PaymentTerms, PlannedExpense, Refund, Sale } from './types';

export const ACCOUNTS: { id: AccountId; name: string }[] = [
  { id: 'cash', name: 'Cash drawer' },
  { id: 'gcash', name: 'GCash' },
  { id: 'maya', name: 'Maya' },
  { id: 'bank', name: 'Bank' },
];

export const accountFor = (m: PayMethod): AccountId => (m === 'cash' ? 'cash' : m === 'gcash' ? 'gcash' : m === 'maya' ? 'maya' : 'bank');

const DAY = 86_400_000;
export { dayKey };

/**
 * Is this payment the deposit the app carried over from the job? Only the app's own flag counts.
 * Sales saved before the flag existed used the ref 'Deposit' on the first cash payment of a repair bill.
 */
export function isDepositPayment(sale: Pick<Sale, 'workOrderId'>, p: Payment, index: number): boolean {
  if (p.isDeposit !== undefined) return p.isDeposit;
  return !!sale.workOrderId && index === 0 && p.method === 'cash' && p.ref === 'Deposit';
}

/** The part of a repair bill's change that is a deposit handed back (it has its own cash entry). */
export function depositRefundOf(s: Sale): number {
  const dep = s.payments.reduce((t, p, i) => t + (isDepositPayment(s, p, i) ? p.amount : 0), 0);
  return Math.min(s.change, Math.max(0, dep - s.total));
}

export interface Flow {
  date: string;
  accountId: AccountId;
  amount: Centavos;
}

/** Money one sale brought in, by account. The deposit was counted when it was taken (CashEntry), so it is skipped. */
export function saleInflowsOf(s: Sale, date: string = s.createdAt): Flow[] {
  const byAcc = new Map<AccountId, Centavos>();
  let changeLeft = s.change - depositRefundOf(s);
  for (const [i, p] of s.payments.entries()) {
    if (isDepositPayment(s, p, i)) continue;
    let amt = p.amount;
    if (p.method === 'cash' && changeLeft > 0) {
      const c = Math.min(changeLeft, amt);
      amt -= c;
      changeLeft -= c;
    }
    if (amt > 0) byAcc.set(accountFor(p.method), (byAcc.get(accountFor(p.method)) ?? 0) + amt);
  }
  return [...byAcc].map(([accountId, amount]) => ({ date, accountId, amount }));
}

/**
 * A voided sale's money came in when it was sold and went out when it was voided (both are real drawer moves).
 * Sales voided before voids were recorded (no voidedAt) never counted at all.
 */
export const countsAsIn = (s: Pick<Sale, 'voided' | 'voidedAt'>) => !s.voided || !!s.voidedAt;

/** Money received from sales, by account. Deposits are counted when taken (CashEntry), so they are skipped here. */
export function salesInflows(sales: Sale[]): Flow[] {
  return sales.filter(countsAsIn).flatMap((s) => saleInflowsOf(s));
}

/** Money handed back by voids (on the day of the void) and refunds. Read from the sales and refunds, never twice. */
export function docOutflows(sales: Sale[], refunds: Refund[] = []): Flow[] {
  const out: Flow[] = [];
  for (const s of sales) if (s.voided && s.voidedAt) out.push(...saleInflowsOf(s, s.voidedAt));
  for (const r of refunds) if (r.amount > 0) out.push({ date: r.createdAt, accountId: r.accountId, amount: r.amount });
  return out;
}

/** Void and refund cash book rows are a record of docOutflows; they are not counted a second time. */
export const isDocEntry = (e: Pick<CashEntry, 'refType'>) => e.refType === 'void' || e.refType === 'refund';

/** Current balance of each account. */
export function balances(accounts: Account[], sales: Sale[], entries: CashEntry[], refunds: Refund[] = []): Record<AccountId, Centavos> {
  const b = { cash: 0, gcash: 0, maya: 0, bank: 0 } as Record<AccountId, Centavos>;
  const since = new Map(accounts.map((a) => [a.id, a.openingDate]));
  for (const a of accounts) b[a.id] += a.openingBalance;
  for (const i of salesInflows(sales)) if (i.date >= (since.get(i.accountId) ?? '')) b[i.accountId] += i.amount;
  for (const o of docOutflows(sales, refunds)) if (o.date >= (since.get(o.accountId) ?? '')) b[o.accountId] -= o.amount;
  for (const e of entries) if (!isDocEntry(e) && e.date >= (since.get(e.accountId) ?? '')) b[e.accountId] += e.direction === 'in' ? e.amount : -e.amount;
  return b;
}

export const totalBalance = (b: Record<AccountId, Centavos>) => b.cash + b.gcash + b.maya + b.bank;

/** When a bill for this supplier is due, from the day the order was sent or received. */
export function billDueDate(terms: PaymentTerms, orderedAt: string, receivedAt: string): string {
  if (terms === 'cash_on_order') return orderedAt;
  if (terms === 'cash_on_delivery') return receivedAt;
  return new Date(new Date(receivedAt).getTime() + (terms === 'net30' ? 30 : 60) * DAY).toISOString();
}

/** Next due date after paying a recurring expense. */
export function advanceDue(e: Pick<PlannedExpense, 'frequency' | 'nextDue' | 'anchorDay'>): string | null {
  if (e.frequency === 'once') return null;
  if (e.frequency === 'weekly') return new Date(new Date(e.nextDue).getTime() + 7 * DAY).toISOString();
  return addMonthKeepingDay(e.nextDue, e.anchorDay).toISOString();
}

/** Average money in per day from sales over the last `days` days. 0 when there is no history. */
export function avgDailyIn(sales: Sale[], days = 30, now = Date.now()): Centavos {
  const from = new Date(now - days * DAY).toISOString();
  // Voided sales are not part of normal trade, so they never raise the estimate.
  const recent = salesInflows(sales.filter((s) => !s.voided)).filter((i) => i.date >= from);
  if (!recent.length) return 0;
  const first = recent.reduce((m, i) => (i.date < m ? i.date : m), recent[0].date);
  const span = Math.max(1, Math.min(days, Math.ceil((now - new Date(first).getTime()) / DAY)));
  return Math.round(recent.reduce((s, i) => s + i.amount, 0) / span);
}

export interface Outflow {
  date: string; // yyyy-mm-dd
  amount: Centavos;
  label: string;
  kind: 'bill' | 'expense' | 'payout' | 'planned_po';
  refId: string | null;
}

/** Everything that must be paid in the next `days` days (overdue items land on today). */
export function upcomingOutflows(bills: Bill[], expenses: PlannedExpense[], days: number, now = Date.now(), supplierName: (id: string) => string = () => 'Supplier'): Outflow[] {
  const today = dayKey(new Date(now));
  const end = dayKey(new Date(now + days * DAY));
  const out: Outflow[] = [];
  for (const b of bills) {
    if (b.status === 'paid') continue;
    const d = dayKey(b.dueDate) < today ? today : dayKey(b.dueDate);
    if (d <= end) out.push({ date: d, amount: b.amount - b.paid, label: supplierName(b.supplierId), kind: 'bill', refId: b.id });
  }
  for (const e of expenses) {
    if (!e.active) continue;
    let due: string | null = e.nextDue;
    let guard = 0;
    while (due && dayKey(due) <= end && guard++ < 60) {
      const d = dayKey(due) < today ? today : dayKey(due);
      out.push({ date: d, amount: e.amount, label: e.name, kind: 'expense', refId: e.id });
      due = advanceDue({ frequency: e.frequency, nextDue: due, anchorDay: e.anchorDay });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface ForecastDay {
  date: string;
  inflow: Centavos;
  outflow: Centavos;
  balance: Centavos; // end of day
  items: Outflow[];
}

export interface Forecast {
  days: ForecastDay[];
  lowest: ForecastDay | null;
  firstShort: ForecastDay | null; // first day the balance goes below the safety buffer
  estimated: boolean; // true when future sales are an estimate from the past
}

/**
 * Day-by-day projection. Future money in is an estimate (average of recent sales),
 * so the screen must label it as such.
 */
export function forecast(startBalance: Centavos, outflows: Outflow[], dailyIn: Centavos, days: number, buffer: Centavos = 0, now = Date.now()): Forecast {
  const res: ForecastDay[] = [];
  let bal = startBalance;
  for (let i = 0; i <= days; i++) {
    const date = dayKey(new Date(now + i * DAY));
    const items = outflows.filter((o) => o.date === date);
    const out = items.reduce((s, o) => s + o.amount, 0);
    const inflow = i === 0 ? 0 : dailyIn;
    bal = bal + inflow - out;
    res.push({ date, inflow, outflow: out, balance: bal, items });
  }
  const lowest = res.reduce<ForecastDay | null>((m, d) => (!m || d.balance < m.balance ? d : m), null);
  const firstShort = res.find((d) => d.balance < buffer) ?? null;
  return { days: res, lowest, firstShort, estimated: dailyIn > 0 };
}

/** Would paying this new amount on this date make the shop short? Used by Smart POs before ordering. */
export function impactOf(base: Forecast, date: string, amount: Centavos, buffer: Centavos = 0) {
  const d = dayKey(date);
  const after = base.days.map((x) => ({ ...x, balance: x.date >= d ? x.balance - amount : x.balance }));
  const lowest = after.reduce((m, x) => (x.balance < m.balance ? x : m), after[0]);
  const firstShort = after.find((x) => x.balance < buffer) ?? null;
  return { lowestBalance: lowest?.balance ?? 0, lowestDate: lowest?.date ?? d, firstShort: firstShort ? { date: firstShort.date, short: buffer - firstShort.balance } : null };
}
