// Pure helpers for the POS screen. No React, no database.
import type { CashEntry, Centavos, PayMethod, Product, Refund, Sale, Shift, StockLevel } from '@/domain/types';
import { countsAsIn, depositRefundOf, docOutflows, isDepositPayment, isDocEntry } from '@/domain/cashflow';
import { MAX_BUNDLE_DEPTH, levelId } from '@/domain/stock';

/** Exact barcode or SKU match (case-insensitive) among active products. */
export function findByCode(products: Product[], code: string): Product | undefined {
  const c = code.trim().toLowerCase();
  if (!c) return undefined;
  return products.find((p) => p.active && (p.barcode.toLowerCase() === c || p.sku.toLowerCase() === c));
}

/** Free-text match on name, brand, SKU or barcode. */
export function matchesQuery(p: Product, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [p.name, p.brand, p.sku, p.barcode].some((x) => x.toLowerCase().includes(s));
}

/** Sellable count at the Store (on hand minus reserved). Bundles are limited by their scarcest part. */
export function storeAvailable(p: Product, products: Map<string, Product>, levels: Map<string, StockLevel>, depth = 0): number {
  const own = (id: string) => {
    const l = levels.get(levelId(id, 'STORE'));
    return l ? Math.max(0, l.quantity - l.reserved) : 0;
  };
  if (p.isBundle && p.bundleItems.length) {
    if (depth >= MAX_BUNDLE_DEPTH) return 0;
    return Math.min(
      ...p.bundleItems.map((b) => {
        const part = products.get(b.productId);
        return part ? Math.floor(storeAvailable(part, products, levels, depth + 1) / Math.max(1, b.qty)) : 0;
      }),
    );
  }
  return own(p.id);
}

/** Quick cash amounts: exact, then round-ups to the next P500 and P1000. */
export function cashChips(due: Centavos): Centavos[] {
  if (due <= 0) return [];
  const up = (step: number) => Math.ceil(due / step) * step;
  const set = new Set<number>([due, up(50_000), up(100_000), up(100_000) + 100_000]);
  return [...set].sort((a, b) => a - b).slice(0, 4);
}

export function billTotals(subtotal: Centavos, discount: Centavos, deposit = 0) {
  const total = Math.max(0, subtotal - discount);
  return { total, due: Math.max(0, total - deposit) };
}

export interface Reading {
  /** Sales that still stand (voided ones are not counted). */
  sales: number;
  /** Money taken by method during the shift, including sales voided later (the void is its own line). */
  byMethod: Record<PayMethod, Centavos>;
  cashSales: Centavos;
  change: Centavos;
  /** Other cash that crossed the drawer during the shift: deposits taken, supplier bills paid, money banked. */
  drawerIn: Centavos;
  drawerOut: Centavos;
  /** Voids and refunds during the shift. Cash is what left the drawer; total is every account. */
  voids: number;
  voidCash: Centavos;
  refunds: number;
  refundCash: Centavos;
  refundTotal: Centavos;
  expectedCash: Centavos;
  /** Sales that still stand, less refunds made during the shift. */
  total: Centavos;
}

const EMPTY_METHODS = (): Record<PayMethod, Centavos> => ({ cash: 0, gcash: 0, maya: 0, bank: 0, card: 0 });

type ShiftWindow = Pick<Shift, 'id' | 'openingCash'> & Partial<Pick<Shift, 'openedAt' | 'closedAt'>>;

/** Did this moment fall inside the shift? Without times (older callers), the shift id decides. */
const inShift = (shift: ShiftWindow, at: string, shiftId: string | null) => {
  if (!shift.openedAt) return shiftId === shift.id;
  return at >= shift.openedAt && (!shift.closedAt || at <= shift.closedAt);
};

/**
 * X-reading for a shift. Expected cash = opening + cash taken - change given
 * + other cash that went into the drawer - cash that came out of it (cash book rows from open to close)
 * - cash handed back by voids and refunds made during the shift.
 * A repair deposit is a cash book row when it is taken, so the deposit line on the final bill is left out.
 * Voids and refunds are read from the sales and refund documents (every device has them), never from their cash book rows.
 */
export function reading(shift: ShiftWindow, sales: Sale[], entries: CashEntry[] = [], refunds: Refund[] = []): Reading {
  const taken = sales.filter((s) => s.shiftId === shift.id && countsAsIn(s));
  const standing = taken.filter((s) => !s.voided);
  const byMethod = EMPTY_METHODS();
  let change = 0;
  let total = 0;
  for (const s of taken) {
    change += s.change - depositRefundOf(s);
    for (const [i, p] of s.payments.entries()) if (!isDepositPayment(s, p, i)) byMethod[p.method] += p.amount;
  }
  for (const s of standing) total += s.total;
  const voided = sales.filter((s) => s.voided && s.voidedAt && inShift(shift, s.voidedAt, s.shiftId));
  const mine = refunds.filter((r) => inShift(shift, r.createdAt, r.shiftId));
  const voidCash = docOutflows(voided).reduce((t, o) => t + (o.accountId === 'cash' ? o.amount : 0), 0);
  const refundCash = mine.reduce((t, r) => t + (r.accountId === 'cash' ? r.amount : 0), 0);
  const refundTotal = mine.reduce((t, r) => t + r.amount, 0);
  let drawerIn = 0;
  let drawerOut = 0;
  for (const e of entries) {
    if (e.accountId !== 'cash' || isDocEntry(e)) continue;
    if (shift.openedAt && e.date < shift.openedAt) continue;
    if (shift.closedAt && e.date > shift.closedAt) continue;
    if (e.direction === 'in') drawerIn += e.amount;
    else drawerOut += e.amount;
  }
  return {
    sales: standing.length,
    byMethod,
    cashSales: byMethod.cash,
    change,
    drawerIn,
    drawerOut,
    voids: voided.length,
    voidCash,
    refunds: mine.length,
    refundCash,
    refundTotal,
    expectedCash: shift.openingCash + byMethod.cash - change + drawerIn - drawerOut - voidCash - refundCash,
    total: total - refundTotal,
  };
}

/** Positive = over, negative = short. */
export const overShort = (counted: Centavos, expected: Centavos) => counted - expected;
