// Pure helpers for the Cash Flow screens. No database access, so they are easy to test.
import {
  avgDailyIn, balances, billDueDate, forecast, totalBalance, upcomingOutflows,
  type Forecast, type Outflow,
} from '@/domain/cashflow';
import { dayKey } from '@/domain/dates';
import { money } from '@/domain/util';
import { mechanicBalances } from '@/domain/labor';
import type { Account, AccountId, Bill, CashEntry, Centavos, ExpenseCategory, PaymentTerms, PlannedExpense, Refund, Sale } from '@/domain/types';

const DAY = 86_400_000;
export { dayKey };
export const DEFAULT_BUFFER: Centavos = 500_000; // 5,000 pesos

/** Format a yyyy-mm-dd (or ISO) date for people in the Philippines, e.g. "Dec 15". */
export function fmtDay(d: string, withYear = false): string {
  const key = dayKey(d);
  return new Date(`${key}T12:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
}

/** When the bill for a PO made now will fall due, by payment terms and the supplier's lead days. */
export function poDueDate(terms: PaymentTerms, leadDays: number, now = Date.now()): string {
  return billDueDate(terms, new Date(now).toISOString(), new Date(now + leadDays * DAY).toISOString());
}

/** Unpaid mechanic shares as one outflow on today. Null when nobody is owed. */
export function mechanicOutflow(sales: Pick<Sale, 'voided' | 'labor'>[], payouts: Pick<CashEntry, 'refId' | 'amount'>[], now = Date.now(), refunds: Pick<Refund, 'labor'>[] = []): Outflow | null {
  let due = 0;
  for (const v of mechanicBalances(sales, payouts, refunds).values()) if (v.due > 0) due += v.due;
  return due > 0 ? { date: dayKey(now), amount: due, label: 'Mechanic labour shares', kind: 'payout', refId: null } : null;
}

export interface ForecastInput {
  accounts: Account[];
  sales: Sale[];
  entries: CashEntry[];
  refunds?: Refund[];
  bills: Bill[];
  expenses: PlannedExpense[];
  days: number;
  buffer: Centavos;
  now?: number;
  supplierName?: (id: string) => string;
}

export function buildForecast(i: ForecastInput) {
  const now = i.now ?? Date.now();
  const bal = balances(i.accounts, i.sales, i.entries, i.refunds ?? []);
  const total = totalBalance(bal);
  const outflows = upcomingOutflows(i.bills, i.expenses, i.days, now, i.supplierName);
  const mech = mechanicOutflow(i.sales, i.entries.filter((e) => e.refType === 'payout'), now, i.refunds ?? []);
  if (mech) outflows.unshift(mech);
  const dailyIn = avgDailyIn(i.sales, 30, now);
  const fc = forecast(total, outflows, dailyIn, i.days, i.buffer, now);
  return { bal, total, outflows, dailyIn, fc };
}

/** Same forecast with one more payment, so several planned POs can be checked one after another. */
export function withPayment(base: Forecast, date: string, amount: Centavos, buffer: Centavos): Forecast {
  const d = dayKey(date);
  const days = base.days.map((x) => ({ ...x, balance: x.date >= d ? x.balance - amount : x.balance }));
  const lowest = days.reduce<Forecast['lowest']>((m, x) => (!m || x.balance < m.balance ? x : m), null);
  return { ...base, days, lowest, firstShort: days.find((x) => x.balance < buffer) ?? null };
}

export interface Headline {
  tone: 'ok' | 'bad';
  title: string;
  /** What is due on the short day. */
  due: Outflow[];
  short: Centavos;
}

export function headline(fc: Forecast, buffer: Centavos, days: number): Headline {
  const s = fc.firstShort;
  if (!s) return { tone: 'ok', title: `You're fine for the next ${days} days`, due: [], short: 0 };
  const short = buffer - s.balance;
  return { tone: 'bad', title: `Heads up: you'll be ${peso(short)} short on ${fmtDay(s.date)}`, due: s.items, short };
}

const peso = (c: Centavos) => money(c);

/** Hint for the Smart POs cash check. */
export const TERMS_DAYS: Partial<Record<PaymentTerms, number>> = { net30: 30, net60: 60 };

export function sumBy<T>(rows: T[], f: (r: T) => number) {
  return rows.reduce((s, r) => s + f(r), 0);
}

/** Group bills by status filter. */
export function filterBills(bills: Bill[], f: 'open' | 'partial' | 'paid' | 'all'): Bill[] {
  return bills.filter((b) => f === 'all' || b.status === f).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** What each supplier is still owed. */
export function owedBySupplier(bills: Bill[]): Map<string, Centavos> {
  const m = new Map<string, Centavos>();
  for (const b of bills) if (b.status !== 'paid') m.set(b.supplierId, (m.get(b.supplierId) ?? 0) + b.amount - b.paid);
  return m;
}

export const PLAN_CATEGORIES: ExpenseCategory[] = ['utilities', 'rent', 'payroll', 'tax', 'incentives', 'marketing', 'other'];

export const PRESETS: { label: string; category: ExpenseCategory; frequency: PlannedExpense['frequency'] }[] = [
  { label: 'Electricity', category: 'utilities', frequency: 'monthly' },
  { label: 'Water', category: 'utilities', frequency: 'monthly' },
  { label: 'Internet', category: 'utilities', frequency: 'monthly' },
  { label: 'Rent', category: 'rent', frequency: 'monthly' },
  { label: 'Payroll', category: 'payroll', frequency: 'weekly' },
  { label: 'BIR tax', category: 'tax', frequency: 'monthly' },
  { label: 'Sales incentives', category: 'incentives', frequency: 'monthly' },
  { label: 'Marketing', category: 'marketing', frequency: 'monthly' },
];

export type { AccountId };
