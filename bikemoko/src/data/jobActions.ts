// Repair job actions that live outside actions.ts.
import { db } from './db';
import { nowISO, uid } from '@/domain/util';
import type { ID } from '@/domain/types';

/**
 * Add a labour (service) line to an open job, walk-ins included. Adding the same service again raises its quantity.
 * The service checklist items are added to the job's checklist once. Queues an `add_job_labor` sync entry.
 */
export async function addJobLabor(id: ID, serviceId: ID, qty = 1) {
  if (!Number.isInteger(qty) || qty <= 0) throw new Error('Quantity must be a whole number above 0');
  return db.transaction('rw', db.workOrders, db.services, db.outbox, async () => {
    const wo = await db.workOrders.get(id);
    const svc = await db.services.get(serviceId);
    if (!wo || !svc) throw new Error('Not found');
    if (wo.status === 'completed' || wo.status === 'cancelled') throw new Error('Labour can only be added to open jobs');
    const has = wo.lines.some((l) => l.kind === 'labor' && l.refId === svc.id);
    const lines = has
      ? wo.lines.map((l) => (l.kind === 'labor' && l.refId === svc.id ? { ...l, qty: l.qty + qty } : l))
      : [...wo.lines, { id: uid(), kind: 'labor' as const, refId: svc.id, name: svc.name, qty, unitPrice: svc.laborFee, durationMins: svc.durationMins }];
    const known = new Set(wo.checklist.map((c) => c.label));
    const checklist = [...wo.checklist, ...svc.checklist.filter((c) => !known.has(c)).map((label) => ({ label, done: false }))];
    await db.workOrders.update(id, { lines, checklist });
    await db.outbox.add({ action: 'add_job_labor', payload: { id, serviceId, qty }, createdAt: nowISO(), syncedAt: null, error: null });
    return true;
  });
}
