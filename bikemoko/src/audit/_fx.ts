// Shared fixtures for the audit tests. Not a test file.
import { useTestDb, db } from '@/data/db';
import { seedIfEmpty } from '@/data/seed';
import * as A from '@/data/actions';
import { levelId } from '@/domain/stock';
import type { JobLine } from '@/domain/types';

let n = 0;
export async function freshDb(seed = true) {
  useTestDb('audit-' + Date.now() + '-' + n++ + '-' + Math.random().toString(36).slice(2));
  if (seed) await seedIfEmpty();
  return db;
}

export const bySku = async (sku: string) => (await db.products.where('sku').equals(sku).first())!;
export const lvl = async (pid: string, loc: 'STORE' | 'WAREHOUSE') => (await db.stock.get(levelId(pid, loc)))!;
export const mechanic = async () => (await db.staff.where('role').equals('mechanic').first())!;
export const customer = async () => (await db.customers.toArray())[0];
export const service = async (name: string) => (await db.services.toArray()).find((s) => s.name === name)!;

let slot = 0;
/** A unique future start time so jobs never clash. */
export const nextStart = () => new Date(Date.UTC(2027, 5, 1, 0, 0) + slot++ * 6 * 3_600_000).toISOString();

/** Estimate -> job (with deposit) -> ready. Returns the work order. */
export async function readyJob(opts: { parts?: { sku: string; qty: number }[]; laborFee?: number; deposit?: number }) {
  const mech = await mechanic();
  const cust = await customer();
  const svc = await service('Basic Tune-Up');
  const lines: JobLine[] = [];
  if (opts.laborFee !== undefined) lines.push({ id: 'lab', kind: 'labor', refId: svc.id, name: svc.name, qty: 1, unitPrice: opts.laborFee, durationMins: 30 });
  for (const [i, p] of (opts.parts ?? []).entries()) {
    const pr = await bySku(p.sku);
    lines.push({ id: 'p' + i, kind: 'part', refId: pr.id, name: pr.name, qty: p.qty, unitPrice: pr.price, durationMins: 0 });
  }
  const est = await A.saveEstimate({ customerId: cust.id, bikeId: null, status: 'draft', complaint: 'x', lines });
  const wo = await A.approveEstimateToJob(est.id, { mechanicId: mech.id, bay: 'Bay 1', start: nextStart() }, opts.deposit ?? 0);
  for (const s of ['checked_in', 'in_repair', 'quality_check', 'ready'] as const) await A.setJobStatus(wo.id, s);
  return (await db.workOrders.get(wo.id))!;
}

export async function supplier(terms: 'cash_on_order' | 'cash_on_delivery' | 'net30' | 'net60') {
  const s = (await db.suppliers.toArray())[0];
  await db.suppliers.update(s.id, { terms });
  return (await db.suppliers.get(s.id))!;
}
