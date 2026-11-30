// Every change to the shop goes through one of these actions.
// Each runs in a single transaction: stock, ledger and documents succeed or fail together.
// Names match the Supabase RPC functions in supabase/schema.sql.
import { db, nextNo } from './db';
import { LedgerTx, expandBundles, levelId, unitCostOf } from '@/domain/stock';
import { jobTotals, canMove, findConflicts } from '@/domain/jobs';
import { settle } from '@/domain/payments';
import { refundableQty } from '@/domain/refunds';
import { reliabilityFrom } from '@/domain/po';
import { laborShare, DEFAULT_SHARE } from '@/domain/labor';
import { billDueDate, advanceDue, ACCOUNTS } from '@/domain/cashflow';
import { dayKey, manilaParts } from '@/domain/dates';
import { docNo, nowISO, uid } from '@/domain/util';
import type {
  Centavos,
  Channel,
  Estimate,
  ID,
  JobLine,
  JobStatus,
  LocationCode,
  NotifyTrigger,
  Payment,
  POItem,
  Sale,
  SaleLine,
  WorkOrder,
  AccountId,
  Bill,
  CashEntry,
  ExpenseCategory,
  PaymentTerms,
  PlannedExpense,
} from '@/domain/types';

const ALL = () => [
  db.staff, db.products, db.stock, db.movements, db.suppliers, db.supplierProducts, db.purchaseOrders,
  db.customers, db.bikes, db.services, db.estimates, db.workOrders, db.sales, db.shifts,
  db.notifications, db.settings, db.counters, db.outbox, db.accounts, db.bills, db.expenses, db.cashEntries, db.refunds,
];

// ---------- Input checks ----------

const isWhole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** Money is whole centavos, never negative. */
function assertMoney(n: unknown, label: string) {
  if (!isWhole(n) || n < 0) throw new Error(`${label} must be a whole number of centavos, 0 or more`);
}

function assertQty(n: unknown, label = 'Quantity') {
  if (!isWhole(n) || n <= 0) throw new Error(`${label} must be a whole number above 0`);
}

const normSerial = (s: string | undefined) => (s ?? '').trim().toLowerCase();

/** A payment typed by a cashier is never the carried-over deposit, whatever its reference says. */
function cashierPayments(payments: Payment[]): Payment[] {
  return payments.map((p) => {
    assertMoney(p.amount, 'A payment');
    const ref = (p.ref ?? '').trim().toLowerCase() === 'deposit' ? 'Deposit (typed)' : (p.ref ?? '');
    return { method: p.method, amount: p.amount, ref, isDeposit: false };
  });
}

async function logOutbox(action: string, payload: unknown) {
  await db.outbox.add({ action, payload, createdAt: nowISO(), syncedAt: null, error: null });
}

async function snapshot(productIds: ID[]) {
  const ids = productIds.flatMap((p) => [levelId(p, 'STORE'), levelId(p, 'WAREHOUSE')]);
  return (await db.stock.bulkGet(ids)).filter((x) => !!x);
}

async function commit(tx: LedgerTx) {
  await db.stock.bulkPut(tx.changed());
  await db.movements.bulkAdd(tx.movements);
}

// ---------- POS ----------

export interface SaleInput {
  lines: { productId: ID; qty: number; unitPrice: Centavos; serial?: string }[];
  laborLines?: { name: string; qty: number; unitPrice: Centavos }[];
  payments: Payment[];
  discount: Centavos;
  customerId?: ID | null;
  staffId?: ID | null;
  shiftId?: ID | null;
  location?: LocationCode;
}

export async function recordSale(input: SaleInput): Promise<Sale> {
  for (const l of input.lines) {
    assertQty(l.qty);
    assertMoney(l.unitPrice, 'The price');
  }
  for (const l of input.laborLines ?? []) {
    assertQty(l.qty, 'Labour quantity');
    assertMoney(l.unitPrice, 'The labour price');
  }
  assertMoney(input.discount, 'The discount');
  const payments = cashierPayments(input.payments);
  return db.transaction('rw', ALL(), async () => {
    const products = new Map((await db.products.bulkGet(input.lines.map((l) => l.productId))).filter((p) => !!p).map((p) => [p!.id, p!]));
    const allProducts = new Map((await db.products.toArray()).map((p) => [p.id, p]));
    // A frame has one serial number: one unit per line, never a serialised part hidden inside a bundle, never a serial sold before.
    const serials = new Set<string>();
    for (const l of input.lines) {
      const p = products.get(l.productId);
      if (!p) continue;
      if (p.isBundle && expandBundles([{ productId: p.id, qty: 1 }], allProducts).some((x) => allProducts.get(x.productId)?.isSerialized)) {
        throw new Error(`${p.name} contains a serialised item, so it cannot be sold as a bundle`);
      }
      if (!p.isSerialized) continue;
      if (l.qty !== 1) throw new Error(`${p.name} is serialised: sell one at a time, each with its own serial number`);
      const sn = normSerial(l.serial);
      if (!sn) throw new Error(`Enter the frame serial number for ${p.name}`);
      if (serials.has(sn)) throw new Error(`Serial number ${l.serial!.trim()} is on this sale twice`);
      serials.add(sn);
    }
    if (serials.size) {
      for (const sale of await db.sales.toArray()) {
        if (sale.voided) continue;
        // A frame that was refunded is back in the shop and may be sold again.
        const left = refundableQty(sale, await db.refunds.where('saleId').equals(sale.id).toArray());
        for (const [i, sl] of sale.lines.entries()) if (sl.serial && left[i] > 0 && serials.has(normSerial(sl.serial))) throw new Error(`Serial number ${sl.serial} was already sold on ${sale.receiptNo}`);
      }
    }
    const parts = expandBundles(input.lines, allProducts);
    const tx = new LedgerTx(await snapshot(parts.map((p) => p.productId)));
    const loc = input.location ?? 'STORE';
    const id = uid();
    for (const p of parts) tx.out(p.productId, loc, p.qty, { reason: 'sale', refId: id, staffId: input.staffId });

    const lines: SaleLine[] = [
      ...input.lines.map((l) => ({
        productId: l.productId,
        name: products.get(l.productId)?.name ?? 'Item',
        qty: l.qty,
        unitPrice: l.unitPrice,
        serial: (l.serial ?? '').trim(),
        kind: 'part' as const,
        unitCost: unitCostOf(l.productId, allProducts),
      })),
      ...(input.laborLines ?? []).map((l) => ({ productId: null, name: l.name, qty: l.qty, unitPrice: l.unitPrice, serial: '', kind: 'labor' as const })),
    ];
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const discount = Math.min(input.discount, subtotal); // a discount can never be more than the goods
    const total = subtotal - discount;
    const st = settle(total, payments);
    if (!st.ok) throw new Error(st.balance > 0 ? 'Payment is short' : 'Only cash can be more than the total');

    const sale: Sale = {
      id,
      receiptNo: docNo('R', await nextNo('receipt')),
      lines,
      payments,
      subtotal,
      discount,
      total,
      change: st.change,
      workOrderId: null,
      customerId: input.customerId ?? null,
      staffId: input.staffId ?? null,
      shiftId: input.shiftId ?? null,
      voided: false,
      createdAt: nowISO(),
      labor: null,
    };
    await commit(tx);
    await db.sales.add(sale);
    await logOutbox('record_sale', { sale, movements: tx.movements });
    return sale;
  });
}

// ---------- Inventory ----------

export async function transferStock(productId: ID, from: LocationCode, to: LocationCode, qty: number, staffId?: ID | null, note = '') {
  return db.transaction('rw', ALL(), async () => {
    const tx = new LedgerTx(await snapshot([productId]));
    tx.transfer(productId, from, to, qty, { staffId, note });
    await commit(tx);
    await logOutbox('transfer_stock', { movements: tx.movements });
  });
}

export async function transferMany(rows: { productId: ID; qty: number }[], staffId?: ID | null) {
  return db.transaction('rw', ALL(), async () => {
    const tx = new LedgerTx(await snapshot(rows.map((r) => r.productId)));
    for (const r of rows) tx.transfer(r.productId, 'WAREHOUSE', 'STORE', r.qty, { staffId, note: 'Replenishment pick-list' });
    await commit(tx);
    await logOutbox('transfer_stock', { movements: tx.movements });
  });
}

export async function adjustCount(productId: ID, location: LocationCode, counted: number, staffId?: ID | null, note = 'Physical count') {
  return db.transaction('rw', ALL(), async () => {
    const snap = await snapshot([productId]);
    const heldBefore = snap.find((l) => l.location === location)?.reserved ?? 0;
    const tx = new LedgerTx(snap);
    tx.setCount(productId, location, counted, { staffId, note });
    // Fewer on the shelf than jobs were promised: the newest jobs lose their part (flagged short) until the books add up.
    const lvl = tx.get(productId, location);
    if (location === 'STORE' && lvl.reserved < heldBefore) {
      const lost = heldBefore - lvl.reserved;
      let freed = 0;
      const open = (await db.workOrders.toArray()).filter((w) => w.status !== 'completed' && w.status !== 'cancelled').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      for (const w of open) {
        if (freed >= lost) break;
        let touched = false;
        const lines = w.lines.map((l) => {
          if (freed >= lost || l.kind !== 'part' || l.refId !== productId || l.short) return l;
          freed += l.qty;
          touched = true;
          return { ...l, short: true };
        });
        if (touched) await db.workOrders.update(w.id, { lines });
      }
      lvl.reserved = Math.max(0, Math.min(heldBefore - freed, lvl.quantity));
    }
    await commit(tx);
    await logOutbox('adjust_stock', { movements: tx.movements });
  });
}

export async function updateLevelSettings(productId: ID, location: LocationCode, patch: { reorderPoint?: number; bin?: string }) {
  if (patch.reorderPoint !== undefined && (!isWhole(patch.reorderPoint) || patch.reorderPoint < 0)) throw new Error('Reorder point must be a whole number, 0 or more');
  const id = levelId(productId, location);
  // One transaction, and only the two settings are written, so a sale that lands at the same moment keeps its quantity.
  return db.transaction('rw', ALL(), async () => {
    const cur = await db.stock.get(id);
    if (cur) await db.stock.update(id, patch);
    else await db.stock.put({ id, productId, location, quantity: 0, reserved: 0, reorderPoint: 0, bin: '', ...patch });
    await logOutbox('update_level', { id, ...patch });
  });
}

// ---------- Purchase orders ----------

export async function createPO(supplierId: ID, items: Omit<POItem, 'receivedQty'>[], leadDays: number, notes = '', terms?: PaymentTerms) {
  if (!items.length) throw new Error('Add at least one item to the order');
  for (const i of items) {
    assertQty(i.qty, 'Order quantity');
    assertMoney(i.unitCost, 'The unit cost');
  }
  return db.transaction('rw', ALL(), async () => {
    const supplier = await db.suppliers.get(supplierId);
    const expected = new Date(Date.now() + leadDays * 86_400_000).toISOString();
    const po = {
      id: uid(),
      poNo: docNo('PO', await nextNo('po')),
      supplierId,
      status: 'draft' as const,
      items: items.map((i) => ({ ...i, receivedQty: 0 })),
      notes,
      createdAt: nowISO(),
      expectedDate: expected,
      receivedDate: null,
      terms: terms ?? supplier?.terms ?? ('cash_on_delivery' as PaymentTerms),
    };
    await db.purchaseOrders.add(po);
    await logOutbox('create_po', po);
    return po;
  });
}

export async function setPOStatus(id: ID, status: 'sent' | 'cancelled') {
  return db.transaction('rw', ALL(), async () => {
    const po = await db.purchaseOrders.get(id);
    if (!po) throw new Error('PO not found');
    // Sending twice (a double tap) changes nothing. Only a draft can be sent; a finished PO cannot be cancelled.
    if (po.status === status) return;
    if (status === 'sent' && po.status !== 'draft') throw new Error(`A ${po.status} order cannot be marked as sent`);
    if (status === 'cancelled' && (po.status === 'received' || po.status === 'cancelled')) throw new Error(`This order is already ${po.status}`);
    await db.purchaseOrders.update(id, { status });
    const bills = await db.bills.where('poId').equals(id).toArray();
    // Cash-on-order suppliers are paid when the order goes out, so the bill starts now (once per PO).
    if (status === 'sent' && po.terms === 'cash_on_order' && !bills.length) {
      const amount = po.items.reduce((s, i) => s + i.qty * i.unitCost, 0);
      await addBill({ supplierId: po.supplierId, poId: po.id, amount, dueDate: nowISO(), notes: po.poNo });
    }
    if (status === 'cancelled') {
      // Bills made when goods arrived (cash on delivery, 30 and 60 days) are for stock that is on the shelf: they stay.
      // A cash-on-order bill covered the whole order, so it shrinks to what was paid, or to the goods already received.
      const received = po.items.reduce((s, i) => s + i.receivedQty * i.unitCost, 0);
      for (const b of bills) {
        if (po.terms !== 'cash_on_order') continue;
        const keep = Math.max(b.paid, received);
        if (keep === 0) {
          await db.bills.delete(b.id);
        } else if (keep < b.amount) {
          await db.bills.update(b.id, { amount: keep, status: b.paid >= keep ? 'paid' : b.paid > 0 ? 'partial' : 'open' });
        }
      }
    }
    await logOutbox('set_po_status', { id, status });
  });
}

async function addBill(b: Pick<Bill, 'supplierId' | 'poId' | 'amount' | 'dueDate' | 'notes'>) {
  if (b.amount <= 0) return null;
  const bill: Bill = { ...b, id: uid(), paid: 0, status: 'open', createdAt: nowISO() };
  await db.bills.add(bill);
  await logOutbox('add_bill', bill);
  return bill;
}

/** Receive a delivery into the warehouse. Partial deliveries are fine. */
export async function receivePO(id: ID, received: { productId: ID; qty: number }[], staffId?: ID | null) {
  return db.transaction('rw', ALL(), async () => {
    const po = await db.purchaseOrders.get(id);
    if (!po) throw new Error('PO not found');
    if (po.status !== 'sent' && po.status !== 'partial') {
      throw new Error(po.status === 'draft' ? 'Mark the order as sent before receiving a delivery' : `This order is ${po.status}, so nothing can be received`);
    }
    for (const r of received) if (r.qty !== 0) assertQty(r.qty, 'Received quantity');
    const tx = new LedgerTx(await snapshot(received.map((r) => r.productId)));
    let value = 0;
    for (const r of received) {
      if (r.qty <= 0) continue;
      const item = po.items.find((i) => i.productId === r.productId);
      if (!item) throw new Error('Item not on this PO');
      if (item.receivedQty + r.qty > item.qty) throw new Error(`Only ${item.qty - item.receivedQty} more of this item are still due on ${po.poNo}`);
      item.receivedQty += r.qty;
      value += r.qty * item.unitCost;
      tx.in(r.productId, 'WAREHOUSE', r.qty, { reason: 'po_receive', refId: po.id, staffId });
      // Keep product cost current with the latest buy price.
      await db.products.update(r.productId, { cost: item.unitCost });
    }
    const done = po.items.every((i) => i.receivedQty >= i.qty);
    po.status = done ? 'received' : 'partial';
    if (done) po.receivedDate = nowISO();
    await commit(tx);
    await db.purchaseOrders.put(po);
    // Bill only what actually arrived. Cash-on-order POs were billed when sent.
    const terms = po.terms ?? 'cash_on_delivery';
    if (terms !== 'cash_on_order' && value > 0) {
      await addBill({ supplierId: po.supplierId, poId: po.id, amount: value, dueDate: billDueDate(terms, po.createdAt, nowISO()), notes: po.poNo });
    }
    if (done) await refreshReliability(po.supplierId);
    await logOutbox('receive_po', { po, movements: tx.movements });
    return po;
  });
}

async function refreshReliability(supplierId: ID) {
  const pos = await db.purchaseOrders.where('supplierId').equals(supplierId).toArray();
  const r = reliabilityFrom(pos);
  if (r != null) await db.suppliers.update(supplierId, { reliability: r });
}

// ---------- Repairs ----------

export async function saveEstimate(e: Omit<Estimate, 'id' | 'estNo' | 'createdAt'> & { id?: ID }) {
  for (const l of e.lines) {
    assertQty(l.qty, 'Line quantity');
    assertMoney(l.unitPrice, 'The line price');
  }
  return db.transaction('rw', ALL(), async () => {
    const existing = e.id ? await db.estimates.get(e.id) : undefined;
    const est: Estimate = existing
      ? { ...existing, ...e, id: existing.id }
      : { ...e, id: uid(), estNo: docNo('E', await nextNo('estimate')), createdAt: nowISO() };
    await db.estimates.put(est);
    await logOutbox('save_estimate', est);
    return est;
  });
}

export interface ScheduleInput {
  mechanicId: ID | null;
  bay: string;
  start: string;
  end?: string;
}

/**
 * Approve & convert: books the calendar, reserves Store parts, assigns the mechanic.
 * Parts that are short are not reserved; the job goes to "Waiting for parts" instead.
 */
export async function approveEstimateToJob(estimateId: ID, sched: ScheduleInput, deposit: Centavos = 0, depositAccount: AccountId = 'cash') {
  assertMoney(deposit, 'The deposit');
  return db.transaction('rw', ALL(), async () => {
    const est = await db.estimates.get(estimateId);
    if (!est) throw new Error('Estimate not found');
    if (est.status === 'converted') throw new Error('Already converted');
    const totals = jobTotals(est.lines);
    deposit = Math.min(deposit, totals.total); // a deposit can never be more than the job
    const end = sched.end ?? new Date(new Date(sched.start).getTime() + Math.max(30, totals.durationMins) * 60_000).toISOString();
    const open = await db.workOrders.toArray();
    const clash = findConflicts(open, { mechanicId: sched.mechanicId, bay: sched.bay, start: sched.start, end });
    if (clash.length) throw new Error(`Time clash with job ${clash[0].jobNo}`);

    const parts = est.lines.filter((l) => l.kind === 'part');
    const tx = new LedgerTx(await snapshot(parts.map((p) => p.refId)));
    let short = false;
    const lines: JobLine[] = est.lines.map((l) => ({ ...l }));
    for (const p of parts) {
      try {
        tx.reserve(p.refId, 'STORE', p.qty);
      } catch {
        short = true;
        lines.find((x) => x.id === p.id)!.short = true;
      }
    }
    const services = await db.services.bulkGet(est.lines.filter((l) => l.kind === 'labor').map((l) => l.refId));
    const checklist = services.flatMap((s) => s?.checklist ?? []).map((label) => ({ label, done: false }));

    const wo: WorkOrder = {
      id: uid(),
      jobNo: docNo('J', await nextNo('job')),
      estimateId: est.id,
      customerId: est.customerId,
      bikeId: est.bikeId,
      mechanicId: sched.mechanicId,
      bay: sched.bay,
      scheduledStart: sched.start,
      scheduledEnd: end,
      actualStart: null,
      actualEnd: null,
      timerSince: null,
      workedMins: 0,
      status: short ? 'waiting_parts' : 'scheduled',
      lines,
      checklist,
      complaint: est.complaint,
      intakeNotes: '',
      photos: [],
      deposit,
      laborSharePct: null,
      createdAt: nowISO(),
    };
    await db.stock.bulkPut(tx.changed());
    await db.workOrders.add(wo);
    await db.estimates.update(est.id, { status: 'converted' });
    if (deposit > 0) await addEntry({ direction: 'in', accountId: depositAccount, amount: deposit, category: 'deposit', refType: 'deposit', refId: wo.id, note: `Deposit ${wo.jobNo}` });
    await logOutbox('approve_estimate_to_job', { wo });
    return wo;
  });
}

/** Walk-in job without a formal estimate. */
export async function createJob(input: Omit<WorkOrder, 'id' | 'jobNo' | 'createdAt' | 'actualStart' | 'actualEnd' | 'timerSince' | 'workedMins' | 'laborSharePct'> & { laborSharePct?: number | null }) {
  return db.transaction('rw', ALL(), async () => {
    const clash = findConflicts(await db.workOrders.toArray(), { mechanicId: input.mechanicId, bay: input.bay, start: input.scheduledStart, end: input.scheduledEnd });
    if (clash.length) throw new Error(`Time clash with job ${clash[0].jobNo}`);
    const tx = new LedgerTx(await snapshot(input.lines.filter((l) => l.kind === 'part').map((l) => l.refId)));
    for (const l of input.lines) if (l.kind === 'part') tx.reserve(l.refId, 'STORE', l.qty);
    const wo: WorkOrder = { ...input, laborSharePct: input.laborSharePct ?? null, id: uid(), jobNo: docNo('J', await nextNo('job')), createdAt: nowISO(), actualStart: null, actualEnd: null, timerSince: null, workedMins: 0 };
    await db.stock.bulkPut(tx.changed());
    await db.workOrders.add(wo);
    await logOutbox('create_job', wo);
    return wo;
  });
}

export async function rescheduleJob(id: ID, sched: { mechanicId: ID | null; bay: string; start: string; end: string }) {
  return db.transaction('rw', ALL(), async () => {
    const clash = findConflicts(await db.workOrders.toArray(), { id, mechanicId: sched.mechanicId, bay: sched.bay, start: sched.start, end: sched.end });
    if (clash.length) throw new Error(`Time clash with job ${clash[0].jobNo}`);
    await db.workOrders.update(id, { mechanicId: sched.mechanicId, bay: sched.bay, scheduledStart: sched.start, scheduledEnd: sched.end });
    await logOutbox('reschedule_job', { id, ...sched });
  });
}

export async function setJobStatus(id: ID, to: JobStatus) {
  return db.transaction('rw', ALL(), async () => {
    const wo = await db.workOrders.get(id);
    if (!wo) throw new Error('Job not found');
    if (!canMove(wo.status, to)) throw new Error(`Can't move from ${wo.status} to ${to}`);
    const patch: Partial<WorkOrder> = { status: to };
    if (to === 'in_repair' && !wo.actualStart) patch.actualStart = nowISO();
    if ((to === 'ready' || to === 'quality_check') && wo.timerSince) {
      patch.workedMins = wo.workedMins + Math.floor((Date.now() - new Date(wo.timerSince).getTime()) / 60_000);
      patch.timerSince = null;
    }
    if (to === 'ready') patch.actualEnd = nowISO();
    if (to === 'cancelled') {
      const tx = new LedgerTx(await snapshot(wo.lines.filter((l) => l.kind === 'part').map((l) => l.refId)));
      for (const l of wo.lines) if (l.kind === 'part' && !l.short) tx.release(l.refId, 'STORE', l.qty);
      await db.stock.bulkPut(tx.changed());
    }
    await db.workOrders.update(id, patch);
    await logOutbox('set_job_status', { id, to });
    return true;
  });
}

export async function toggleTimer(id: ID) {
  const wo = await db.workOrders.get(id);
  if (!wo) return;
  if (wo.timerSince) {
    const add = Math.floor((Date.now() - new Date(wo.timerSince).getTime()) / 60_000);
    await db.workOrders.update(id, { timerSince: null, workedMins: wo.workedMins + add });
  } else {
    const patch: Partial<WorkOrder> = { timerSince: nowISO() };
    if (wo.status === 'scheduled' || wo.status === 'checked_in') {
      patch.status = 'in_repair';
      patch.actualStart = wo.actualStart ?? nowISO();
    }
    await db.workOrders.update(id, patch);
  }
  await logOutbox('toggle_timer', { id });
}

/** Mechanic adds a part mid-repair. Reserves it now; the customer re-approves the higher total. */
export async function addJobPart(id: ID, productId: ID, qty: number) {
  return db.transaction('rw', ALL(), async () => {
    const wo = await db.workOrders.get(id);
    const p = await db.products.get(productId);
    if (!wo || !p) throw new Error('Not found');
    if (wo.status === 'completed' || wo.status === 'cancelled') throw new Error('Parts can only be added to open jobs');
    assertQty(qty);
    const tx = new LedgerTx(await snapshot([productId]));
    tx.reserve(productId, 'STORE', qty);
    const lines = [...wo.lines, { id: uid(), kind: 'part' as const, refId: productId, name: p.name, qty, unitPrice: p.price, durationMins: 0 }];
    await db.stock.bulkPut(tx.changed());
    await db.workOrders.update(id, { lines });
    await logOutbox('add_job_part', { id, productId, qty });
    return true;
  });
}

// The deposit is not editable here: it only comes from the cash book (a deposit cash entry), as in the cloud.
export async function updateJob(id: ID, patch: Partial<Pick<WorkOrder, 'checklist' | 'intakeNotes' | 'photos' | 'complaint'>>) {
  await db.workOrders.update(id, patch);
  await logOutbox('update_job', { id, ...patch });
}

/**
 * Bill a finished job: reserved parts leave the shelf for good, labour is logged
 * for the mechanic, and the deposit is credited.
 */
export async function completeRepairBilling(id: ID, input: Payment[], discount: Centavos = 0, staffId?: ID | null, shiftId?: ID | null) {
  assertMoney(discount, 'The discount');
  const payments = cashierPayments(input);
  return db.transaction('rw', ALL(), async () => {
    const wo = await db.workOrders.get(id);
    if (!wo) throw new Error('Job not found');
    if (wo.status !== 'ready') throw new Error('Only jobs marked Ready can be billed');
    const parts = wo.lines.filter((l) => l.kind === 'part');
    const tx = new LedgerTx(await snapshot(parts.map((p) => p.refId)));
    const saleId = uid();
    for (const p of parts) {
      if (p.short) tx.out(p.refId, 'STORE', p.qty, { reason: 'repair', refId: saleId, staffId, note: wo.jobNo });
      else tx.out(p.refId, 'STORE', p.qty, { reason: 'repair', refId: saleId, staffId, note: wo.jobNo }, true);
    }
    const totals = jobTotals(wo.lines);
    discount = Math.min(discount, totals.total);
    const total = totals.total - discount;
    const due = Math.max(0, total - wo.deposit);
    // A deposit bigger than the final bill (e.g. after a discount): the extra goes back to the customer.
    const excess = Math.max(0, wo.deposit - total);
    if (excess > 0 && payments.some((p) => p.amount > 0)) throw new Error('The deposit already covers this bill. There is nothing more to collect.');
    const allProducts = new Map((await db.products.toArray()).map((p) => [p.id, p]));
    const mech = wo.mechanicId ? await db.staff.get(wo.mechanicId) : undefined;
    const pct = wo.laborSharePct ?? mech?.laborSharePct ?? DEFAULT_SHARE;
    const labor = laborShare(wo.lines, discount, wo.mechanicId, pct);
    const st = settle(due, payments);
    if (!st.ok) throw new Error(st.balance > 0 ? 'Payment is short' : 'Only cash can be more than the balance');
    const sale: Sale = {
      id: saleId,
      receiptNo: docNo('R', await nextNo('receipt')),
      lines: wo.lines.map((l) => ({
        productId: l.kind === 'part' ? l.refId : null, name: l.name, qty: l.qty, unitPrice: l.unitPrice, serial: '', kind: l.kind,
        ...(l.kind === 'part' ? { unitCost: unitCostOf(l.refId, allProducts) } : {}),
      })),
      payments: wo.deposit ? [{ method: 'cash', amount: wo.deposit, ref: 'Deposit', isDeposit: true }, ...payments] : payments,
      subtotal: totals.total,
      discount,
      total,
      change: st.change + excess,
      workOrderId: wo.id,
      customerId: wo.customerId,
      staffId: staffId ?? null,
      shiftId: shiftId ?? null,
      voided: false,
      createdAt: nowISO(),
      labor,
    };
    await commit(tx);
    await db.sales.add(sale);
    await db.workOrders.update(id, { status: 'completed' });
    if (excess > 0) {
      const dep = await db.cashEntries.where('refId').equals(wo.id).filter((e) => e.refType === 'deposit' && e.direction === 'in').first();
      await addEntry({ direction: 'out', accountId: dep?.accountId ?? 'cash', amount: excess, category: 'deposit', refType: 'deposit', refId: wo.id, note: `Deposit change returned ${wo.jobNo}`, staffId });
    }
    await logOutbox('complete_repair_billing', { sale, movements: tx.movements });
    return sale;
  });
}

// ---------- Customers & notifications ----------

export async function logNotification(customerId: ID, workOrderId: ID | null, channel: Channel, trigger: NotifyTrigger, body: string) {
  const row = { id: uid(), customerId, workOrderId, channel, trigger, body, createdAt: nowISO() };
  await db.notifications.add(row);
  await logOutbox('log_notification', row);
}

// ---------- Shifts (X / Z reading) ----------

export async function openShift(staffId: ID, openingCash: Centavos) {
  assertMoney(openingCash, 'Opening cash');
  return db.transaction('rw', ALL(), async () => {
    if (await db.shifts.where('staffId').equals(staffId).filter((x) => !x.closedAt).count()) throw new Error('This person already has a shift open');
    const s = { id: uid(), staffId, openedAt: nowISO(), closedAt: null, openingCash, countedCash: null };
    await db.shifts.add(s);
    await logOutbox('open_shift', s);
    return s;
  });
}

export async function closeShift(id: ID, countedCash: Centavos) {
  assertMoney(countedCash, 'Counted cash');
  return db.transaction('rw', ALL(), async () => {
    const sh = await db.shifts.get(id);
    if (!sh) throw new Error('Shift not found');
    if (sh.closedAt) throw new Error('This shift is already closed');
    await db.shifts.update(id, { closedAt: nowISO(), countedCash });
    await logOutbox('close_shift', { id, countedCash });
  });
}

// ---------- Labour split ----------

/** Owner override of the mechanic's share on one job (e.g. 100 when it is the mechanic's own customer). */
export async function setJobLaborShare(id: ID, pct: number | null) {
  await db.workOrders.update(id, { laborSharePct: pct });
  await logOutbox('set_job_labor_share', { id, pct });
}

// ---------- Cash flow ----------

async function addEntry(e: Omit<CashEntry, 'id' | 'date' | 'staffId'> & { date?: string; staffId?: ID | null }) {
  if (!isWhole(e.amount) || !(e.amount > 0)) throw new Error('Amount must be a whole number of centavos above zero');
  const row: CashEntry = { ...e, id: uid(), date: e.date ?? nowISO(), staffId: e.staffId ?? null };
  await db.cashEntries.add(row);
  await logOutbox('add_cash_entry', row);
  return row;
}

export async function saveAccount(id: AccountId, openingBalance: Centavos, openingDate: string) {
  const name = ACCOUNTS.find((a) => a.id === id)?.name ?? id;
  await db.accounts.put({ id, name, openingBalance, openingDate });
  await logOutbox('save_account', { id, openingBalance, openingDate });
}

/** Pay all or part of a supplier bill. */
export async function payBill(id: ID, amount: Centavos, accountId: AccountId, staffId?: ID | null) {
  if (!isWhole(amount) || amount <= 0) throw new Error('Amount must be a whole number of centavos above zero');
  return db.transaction('rw', ALL(), async () => {
    const b = await db.bills.get(id);
    if (!b) throw new Error('Bill not found');
    const left = b.amount - b.paid;
    if (amount > left) throw new Error('That is more than the bill balance');
    await addEntry({ direction: 'out', accountId, amount, category: 'supplier', refType: 'bill', refId: id, note: b.notes, staffId });
    const paid = b.paid + amount;
    await db.bills.update(id, { paid, status: paid >= b.amount ? 'paid' : 'partial' });
  });
}

export async function saveExpense(e: Omit<PlannedExpense, 'id'> & { id?: ID }) {
  assertMoney(e.amount, 'The amount');
  const row: PlannedExpense = { ...e, id: e.id ?? uid() };
  if (row.frequency === 'monthly') {
    // Remember the day of the month it belongs on, so a short month never moves it for good.
    const old = e.id ? await db.expenses.get(e.id) : undefined;
    const same = old && dayKey(old.nextDue) === dayKey(row.nextDue);
    row.anchorDay = same && old.anchorDay ? old.anchorDay : manilaParts(row.nextDue).day;
  } else row.anchorDay = null;
  await db.expenses.put(row);
  await logOutbox('save_expense', row);
  return row;
}

/** Pay a planned expense now; recurring ones roll forward to their next due date. */
export async function payExpense(id: ID, amount: Centavos, accountId?: AccountId, staffId?: ID | null) {
  return db.transaction('rw', ALL(), async () => {
    const e = await db.expenses.get(id);
    if (!e) throw new Error('Expense not found');
    await addEntry({ direction: 'out', accountId: accountId ?? e.accountId, amount, category: e.category, refType: 'expense', refId: id, note: e.name, staffId });
    const next = advanceDue(e);
    await db.expenses.update(id, next ? { nextDue: next } : { active: false });
  });
}

/** One-off money in or out that is not a sale (e.g. owner adds cash, buys supplies). */
export async function recordCash(direction: 'in' | 'out', accountId: AccountId, amount: Centavos, category: ExpenseCategory | 'other_income' | 'adjustment', note: string, staffId?: ID | null) {
  return db.transaction('rw', ALL(), () => addEntry({ direction, accountId, amount, category, refType: 'manual', refId: null, note, staffId }));
}

/** Move money between accounts, e.g. deposit the cash drawer to the bank. */
export async function transferCash(from: AccountId, to: AccountId, amount: Centavos, note = '', staffId?: ID | null) {
  if (from === to) throw new Error('Pick two different accounts');
  return db.transaction('rw', ALL(), async () => {
    await addEntry({ direction: 'out', accountId: from, amount, category: 'transfer', refType: 'transfer', refId: null, note, staffId });
    await addEntry({ direction: 'in', accountId: to, amount, category: 'transfer', refType: 'transfer', refId: null, note, staffId });
  });
}

/** Pay a mechanic their labour share. */
export async function payMechanic(mechanicId: ID, amount: Centavos, accountId: AccountId, note = '', staffId?: ID | null) {
  return db.transaction('rw', ALL(), () => addEntry({ direction: 'out', accountId, amount, category: 'commission', refType: 'payout', refId: mechanicId, note, staffId }));
}
