// Mechanic labour split. Default 65% mechanic / 35% shop; some mechanics or jobs are 100% / 0%.
import type { Centavos, ID, JobLine, LaborShare } from './types';

export const DEFAULT_SHARE = 65;
export const SHARE_OPTIONS = [65, 100] as const;

/**
 * Split the labour on a bill. A bill discount is spread over parts and labour in
 * proportion, so the mechanic and the shop share the labour part of it.
 */
export function laborShare(lines: Pick<JobLine, 'kind' | 'qty' | 'unitPrice'>[], discount: Centavos, mechanicId: ID | null, pct: number): LaborShare | null {
  if (!mechanicId) return null;
  const labor = lines.filter((l) => l.kind === 'labor').reduce((s, l) => s + l.qty * l.unitPrice, 0);
  if (labor <= 0) return null;
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const laborDiscount = total > 0 ? Math.round((Math.min(discount, total) * labor) / total) : 0;
  const net = Math.max(0, labor - laborDiscount);
  const p = Math.min(100, Math.max(0, pct));
  const mechanic = Math.round((net * p) / 100);
  return { mechanicId, pct: p, net, mechanic, shop: net - mechanic };
}

/** What each mechanic has earned minus what has been paid out. Refunded labour (negative adjustments) comes off. */
export function mechanicBalances(
  sales: { voided: boolean; labor: LaborShare | null }[],
  payouts: { refId: ID | null; amount: Centavos }[],
  refunds: { labor: LaborShare | null }[] = [],
): Map<ID, { earned: Centavos; paid: Centavos; due: Centavos }> {
  const m = new Map<ID, { earned: number; paid: number; due: number }>();
  const get = (id: ID) => m.get(id) ?? (m.set(id, { earned: 0, paid: 0, due: 0 }), m.get(id)!);
  for (const s of sales) if (!s.voided && s.labor) get(s.labor.mechanicId).earned += s.labor.mechanic;
  for (const r of refunds) if (r.labor) get(r.labor.mechanicId).earned += r.labor.mechanic;
  for (const p of payouts) if (p.refId) get(p.refId).paid += p.amount;
  for (const v of m.values()) v.due = v.earned - v.paid;
  return m;
}
