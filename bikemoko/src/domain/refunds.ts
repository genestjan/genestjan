// Voids and refunds: the maths, shared by the actions, the reports, the cash flow and the X-reading.
// The server (supabase/schema.sql v5: void_sale, refund_sale) uses the same formulas, so both sides get the same centavo.
import { dayKey } from './dates';
import type { AccountId, Centavos, LaborShare, PayMethod, Refund, Sale } from './types';

/** How many of each sale line were already handed back. */
export function refundedByLine(refunds: Pick<Refund, 'lines'>[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of refunds) for (const l of r.lines) m.set(l.lineIndex, (m.get(l.lineIndex) ?? 0) + l.qty);
  return m;
}

/** Units of each line that can still be refunded. */
export function refundableQty(sale: Pick<Sale, 'lines'>, refunds: Pick<Refund, 'lines'>[]): number[] {
  const done = refundedByLine(refunds);
  return sale.lines.map((l, i) => Math.max(0, l.qty - (done.get(i) ?? 0)));
}

/** Gross (before discount) value of the given quantities of sale lines. */
const grossOf = (sale: Pick<Sale, 'lines'>, picks: Iterable<[number, number]>, kind?: 'labor' | 'part') => {
  let g = 0;
  for (const [i, q] of picks) {
    const l = sale.lines[i];
    if (l && (!kind || l.kind === kind)) g += q * l.unitPrice;
  }
  return g;
};

/** Money that goes with this much gross: the line's share of the bill after the discount. */
const share = (sale: Pick<Sale, 'subtotal' | 'total'>, gross: Centavos) => (sale.subtotal > 0 ? Math.round((gross * sale.total) / sale.subtotal) : 0);

export interface RefundPick {
  lineIndex: number;
  qty: number;
}

/** Check the picked lines against what is left to refund. Throws a plain-English error. */
export function checkPicks(sale: Pick<Sale, 'lines'>, prior: Pick<Refund, 'lines'>[], picks: RefundPick[]) {
  if (!picks.length) throw new Error('Pick at least one item to refund');
  const left = refundableQty(sale, prior);
  const seen = new Set<number>();
  for (const p of picks) {
    if (!Number.isInteger(p.lineIndex) || !sale.lines[p.lineIndex]) throw new Error('That item is not on this sale');
    if (seen.has(p.lineIndex)) throw new Error('An item is picked twice');
    seen.add(p.lineIndex);
    if (!Number.isInteger(p.qty) || p.qty <= 0) throw new Error('Quantity must be a whole number above 0');
    if (p.qty > left[p.lineIndex]) throw new Error(`Only ${left[p.lineIndex]} of ${sale.lines[p.lineIndex].name} can still be refunded`);
  }
}

/**
 * Money to hand back for these lines. Worked out on everything refunded so far, so several partial refunds
 * always add up to exactly the sale total, never a centavo more.
 */
export function refundAmount(sale: Pick<Sale, 'lines' | 'subtotal' | 'total'>, prior: Pick<Refund, 'lines'>[], picks: RefundPick[]): Centavos {
  const before = refundedByLine(prior);
  const after = new Map(before);
  for (const p of picks) after.set(p.lineIndex, (after.get(p.lineIndex) ?? 0) + p.qty);
  return share(sale, grossOf(sale, after)) - share(sale, grossOf(sale, before));
}

/**
 * The cut to the mechanic's share when labour is refunded: the same part of the billing snapshot as the labour
 * handed back, worked out cumulatively. Returned as negative numbers; the snapshot on the sale is never changed.
 */
export function refundLabor(sale: Pick<Sale, 'lines' | 'labor'>, prior: Pick<Refund, 'lines'>[], picks: RefundPick[]): LaborShare | null {
  const snap = sale.labor;
  if (!snap) return null;
  const total = grossOf(sale, sale.lines.map((l, i) => [i, l.qty] as [number, number]), 'labor');
  if (total <= 0) return null;
  const before = refundedByLine(prior);
  const after = new Map(before);
  for (const p of picks) after.set(p.lineIndex, (after.get(p.lineIndex) ?? 0) + p.qty);
  const b = grossOf(sale, before, 'labor');
  const a = grossOf(sale, after, 'labor');
  if (a === b) return null;
  const cut = (v: Centavos) => Math.round((v * a) / total) - Math.round((v * b) / total);
  const net = cut(snap.net);
  const mechanic = cut(snap.mechanic);
  return { mechanicId: snap.mechanicId, pct: snap.pct, net: -net, mechanic: -mechanic, shop: -(net - mechanic) };
}

export const methodForAccount = (a: AccountId): PayMethod => a;

/** Is this sale line (a frame with a serial) still with the customer? */
export const lineStillSold = (sale: Pick<Sale, 'voided' | 'lines'>, refunds: Pick<Refund, 'lines'>[], index: number) =>
  !sale.voided && refundableQty(sale, refunds)[index] > 0;

// ---------- Who may void ----------

export interface VoidRule {
  role: string;
  /** The open shift on this device, if any. */
  openShiftId: string | null;
  now?: number;
}

/**
 * A cashier may void only a sale from the shift that is open now (or, for a sale made with no shift, from today).
 * The owner may void any sale. The cloud checks the same rule (void_sale).
 */
export function canVoidNow(sale: Pick<Sale, 'shiftId' | 'createdAt' | 'voided'>, r: VoidRule): boolean {
  if (sale.voided) return false;
  if (r.role === 'owner') return true;
  if (r.role !== 'cashier') return false;
  if (sale.shiftId) return sale.shiftId === r.openShiftId;
  return dayKey(sale.createdAt) === dayKey(r.now ?? Date.now());
}
