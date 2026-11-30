// Pure helpers for the POS screen. No React, no database.
import type { CashEntry, Centavos, PayMethod, Product, Sale, Shift, StockLevel } from '@/domain/types';
import { depositRefundOf, isDepositPayment } from '@/domain/cashflow';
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
  sales: number;
  byMethod: Record<PayMethod, Centavos>;
  cashSales: Centavos;
  change: Centavos;
  /** Other cash that crossed the drawer during the shift: deposits taken, supplier bills paid, money banked. */
  drawerIn: Centavos;
  drawerOut: Centavos;
  expectedCash: Centavos;
  total: Centavos;
}

const EMPTY_METHODS = (): Record<PayMethod, Centavos> => ({ cash: 0, gcash: 0, maya: 0, bank: 0, card: 0 });

/**
 * X-reading for a shift. Expected cash = opening + cash taken - change given
 * + other cash that went into the drawer - cash that came out of it (cash book rows from open to close).
 * A repair deposit is a cash book row when it is taken, so the deposit line on the final bill is left out.
 */
export function reading(shift: Pick<Shift, 'id' | 'openingCash'> & Partial<Pick<Shift, 'openedAt' | 'closedAt'>>, sales: Sale[], entries: CashEntry[] = []): Reading {
  const mine = sales.filter((s) => s.shiftId === shift.id && !s.voided);
  const byMethod = EMPTY_METHODS();
  let change = 0;
  let total = 0;
  for (const s of mine) {
    change += s.change - depositRefundOf(s);
    total += s.total;
    for (const [i, p] of s.payments.entries()) if (!isDepositPayment(s, p, i)) byMethod[p.method] += p.amount;
  }
  let drawerIn = 0;
  let drawerOut = 0;
  for (const e of entries) {
    if (e.accountId !== 'cash') continue;
    if (shift.openedAt && e.date < shift.openedAt) continue;
    if (shift.closedAt && e.date > shift.closedAt) continue;
    if (e.direction === 'in') drawerIn += e.amount;
    else drawerOut += e.amount;
  }
  return {
    sales: mine.length,
    byMethod,
    cashSales: byMethod.cash,
    change,
    drawerIn,
    drawerOut,
    expectedCash: shift.openingCash + byMethod.cash - change + drawerIn - drawerOut,
    total,
  };
}

/** Positive = over, negative = short. */
export const overShort = (counted: Centavos, expected: Centavos) => counted - expected;
