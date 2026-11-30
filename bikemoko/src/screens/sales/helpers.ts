// Pure helpers for Sales history and Needs review. No React, no database.
import { DAY_MS, dayKey } from '@/domain/dates';
import type { Customer, Product, Sale, StockLevel } from '@/domain/types';
import type { OutboxRow } from '@/data/db';

export type Range = 'today' | '7d' | '30d' | 'all';

/** Start of the range in the shop's day (Manila), as an ISO string. */
export function sinceFor(r: Range, now = Date.now()): string {
  if (r === 'all') return '';
  const days = r === 'today' ? 0 : r === '7d' ? 6 : 29;
  return new Date(`${dayKey(now - days * DAY_MS)}T00:00:00+08:00`).toISOString();
}

/** Receipt number, customer name or phone. Spaces and dashes in the receipt number do not matter. */
export function matchSale(s: Pick<Sale, 'receiptNo'>, q: string, customer?: Pick<Customer, 'name' | 'phone'>): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  const squash = (x: string) => x.toLowerCase().replace(/[\s-]/g, '');
  if (squash(s.receiptNo).includes(squash(t))) return true;
  if (!customer) return false;
  return customer.name.toLowerCase().includes(t) || (!!customer.phone && squash(customer.phone).includes(squash(t)));
}

export interface ReviewItem {
  key: string;
  kind: 'cloud' | 'oversold' | 'parked';
  title: string;
  reason: string;
  at: string;
  saleId?: string;
  outboxId?: number;
  /** Refused changes: the sync action (void_sale can be sent again with the owner PIN). */
  action?: string;
  /** Products whose stock count should be checked. */
  productIds: string[];
}

const ACTION_LABEL: Record<string, string> = {
  record_sale: 'Sale', complete_repair_billing: 'Repair bill', void_sale: 'Void', refund_sale: 'Refund', refund_deposit: 'Deposit refund',
  transfer_stock: 'Stock transfer', adjust_stock: 'Stock count', receive_po: 'Delivery', add_cash_entry: 'Cash book entry',
};

type Row = OutboxRow & { reviewedAt?: string | null };

/**
 * Everything the owner should look at:
 *  - sales the cloud flagged (review_stock) and nobody has marked checked;
 *  - sales on this device that sold an item whose stock is now below zero (oversold), newest sale per item;
 *  - changes the cloud refused (parked in the sync queue) and nobody has marked checked.
 */
export function reviewItems(sales: Sale[], levels: StockLevel[], products: Map<string, Product>, outbox: Row[]): ReviewItem[] {
  const out: ReviewItem[] = [];
  const flagged = new Set<string>();
  for (const s of sales) {
    if (!s.reviewStock || s.reviewedAt) continue;
    flagged.add(s.id);
    out.push({
      key: `c:${s.id}`, kind: 'cloud', title: `${s.receiptNo}${s.voided ? ' (voided)' : ''}`, reason: s.reviewNote || 'The cloud flagged this sale',
      at: s.createdAt, saleId: s.id, productIds: s.lines.filter((l) => l.productId).map((l) => l.productId!),
    });
  }
  const below = new Map<string, number>();
  for (const l of levels) if (l.quantity < 0) below.set(l.productId, Math.min(below.get(l.productId) ?? 0, l.quantity));
  if (below.size) {
    const newest = new Map<string, Sale>();
    for (const s of sales) {
      if (s.voided || s.reviewedAt || flagged.has(s.id)) continue;
      for (const l of s.lines) {
        if (!l.productId || !below.has(l.productId)) continue;
        const cur = newest.get(l.productId);
        if (!cur || s.createdAt > cur.createdAt) newest.set(l.productId, s);
      }
    }
    const bySale = new Map<string, { sale: Sale; ids: string[] }>();
    for (const [pid, s] of newest) {
      const e = bySale.get(s.id) ?? { sale: s, ids: [] };
      e.ids.push(pid);
      bySale.set(s.id, e);
    }
    for (const { sale, ids } of bySale.values()) {
      out.push({
        key: `o:${sale.id}`, kind: 'oversold', title: sale.receiptNo, at: sale.createdAt, saleId: sale.id, productIds: ids,
        reason: ids.map((id) => `Stock of ${products.get(id)?.name ?? 'an item'} is below zero (${below.get(id)})`).join('. '),
      });
    }
  }
  for (const r of outbox) {
    if (r.syncedAt !== null || !r.error || r.reviewedAt) continue;
    const p = (r.payload ?? {}) as Record<string, { receiptNo?: string; id?: string; productId?: string }[] & { receiptNo?: string }>;
    const ref = (p.sale as { receiptNo?: string } | undefined)?.receiptNo ?? (p.refund as { refundNo?: string } | undefined)?.refundNo ?? '';
    const moves = (p.movements as unknown as { productId?: string }[] | undefined) ?? [];
    out.push({
      key: `p:${r.id}`, kind: 'parked', title: `${ACTION_LABEL[r.action] ?? r.action.replace(/_/g, ' ')}${ref ? ` ${ref}` : ''} was not saved in the cloud`,
      reason: r.error, at: r.createdAt, outboxId: r.id, action: r.action, productIds: moves.map((m) => m.productId).filter((x): x is string => !!x),
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
