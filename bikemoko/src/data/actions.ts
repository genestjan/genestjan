// Every change to the shop goes through one of these actions.
// Each runs in a single transaction: stock, ledger and documents succeed or fail together.
// Names match the Supabase RPC functions in supabase/schema.sql.
import { db, nextNo } from './db';
import { LedgerTx, expandBundles, levelId } from '@/domain/stock';
import { jobTotals, canMove, findConflicts } from '@/domain/jobs';
import { settle } from '@/domain/payments';
import { reliabilityFrom } from '@/domain/po';
import { laborShare, DEFAULT_SHARE } from '@/domain/labor';
import { billDueDate, advanceDue, ACCOUNTS } from '@/domain/cashflow';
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
  db.notifications, db.settings, db.counters, db.outbox, db.accounts, db.bills, db.expenses, db.cashEntries,
];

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
  return db.transaction('rw', ALL(), async () => {
    const products = new Map((await db.products.bulkGet(input.lines.map((l) => l.productId))).filter((p) => !!p).map((p) => [p!.id, p!]));
    const allProducts = new Map((await db.products.toArray()).map((p) => [p.id, p]));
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
        serial: l.serial ?? '',
        kind: 'part' as const,
      })),
      ...(input.laborLines ?? []).map((l) => ({ productId: null, name: l.name, qty: l.qty, unitPrice: l.unitPrice, serial: '', kind: 'labor' as const })),
    ];
    for (const l of lines) {
      const p = l.productId ? products.get(l.productId) : null;
      if (p?.isSerialized && !l.serial) throw new Error(`Enter the frame serial number for ${p.name}`);
    }
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const total = Math.max(0, subtotal - input.discount);
    const st = settle(total, input.payments);
    if (!st.ok) throw new Error(st.balance > 0 ? 'Payment is short' : 'Only cash can be more than the total');

    const sale: Sale = {
      id,
      receiptNo: docNo('R', await nextNo('receipt')),
      lines,
      payments: input.payments,
      subtotal,
      discount: input.discount,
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
    const tx = new LedgerTx(await snapshot([productId]));
    tx.setCount(productId, location, counted, { staffId, note });
    await commit(tx);
    await logOutbox('adjust_stock', { movements: tx.movements });
  });
}

export async function updateLevelSettings(productId: ID, location: LocationCode, patch: { reorderPoint?: number; bin?: string }) {
  const id = levelId(productId, location);
  const cur = (await db.stock.get(id)) ?? { id, productId, location, quantity: 0, reserved: 0, reorderPoint: 0, bin: '' };
  await db.stock.put({ ...cur, ...patch });
  await logOutbox('update_level', { id, ...patch });
}

// ---------- Purchase orders ----------

export async function createPO(supplierId: ID, items: Omit<POItem, 'receivedQty'>[], leadDays: number, notes = '', terms?: PaymentTerms) {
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
    await db.purchaseOrders.update(id, { status });
    // Cash-on-order suppliers are paid when the order goes out, so the bill starts now.
    if (status === 'sent' && po.terms === 'cash_on_order') {
      const amount = po.items.reduce((s, i) => s + i.qty * i.unitCost, 0);
      await addBill({ supplierId: po.supplierId, poId: po.id, amount, dueDate: nowISO(), notes: po.poNo });
    }
    if (status === 'cancelled') {
      const open = await db.bills.where('poId').equals(id).filter((b) => b.paid === 0).toArray();
      for (const b of open) await db.bills.delete(b.id);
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
    const tx = new LedgerTx(await snapshot(received.map((r) => r.productId)));
    let value = 0;
    for (const r of received) {
      if (r.qty <= 0) continue;
      const item = po.items.find((i) => i.productId === r.productId);
      if (!item) throw new Error('Item not on this PO');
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
    if (terms !== 'cash_on_order') {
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
  return db.transaction('rw', ALL(), async () => {
    const est = await db.estimates.get(estimateId);
    if (!est) throw new Error('Estimate not found');
    if (est.status === 'converted') throw new Error('Already converted');
    const totals = jobTotals(est.lines);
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
    const tx = new LedgerTx(await snapshot([productId]));
    tx.reserve(productId, 'STORE', qty);
    const lines = [...wo.lines, { id: uid(), kind: 'part' as const, refId: productId, name: p.name, qty, unitPrice: p.price, durationMins: 0 }];
    await db.stock.bulkPut(tx.changed());
    await db.workOrders.update(id, { lines });
    await logOutbox('add_job_part', { id, productId, qty });
  });
}

export async function updateJob(id: ID, patch: Partial<Pick<WorkOrder, 'checklist' | 'intakeNotes' | 'photos' | 'complaint' | 'deposit'>>) {
  await db.workOrders.update(id, patch);
  await logOutbox('update_job', { id, ...patch });
}

/**
 * Bill a finished job: reserved parts leave the shelf for good, labour is logged
 * for the mechanic, and the deposit is credited.
 */
export async function completeRepairBilling(id: ID, payments: Payment[], discount: Centavos = 0, staffId?: ID | null, shiftId?: ID | null) {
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
    const total = Math.max(0, totals.total - discount);
    const due = Math.max(0, total - wo.deposit);
    const mech = wo.mechanicId ? await db.staff.get(wo.mechanicId) : undefined;
    const pct = wo.laborSharePct ?? mech?.laborSharePct ?? DEFAULT_SHARE;
    const labor = laborShare(wo.lines, discount, wo.mechanicId, pct);
    const st = settle(due, payments);
    if (!st.ok) throw new Error(st.balance > 0 ? 'Payment is short' : 'Only cash can be more than the balance');
    const sale: Sale = {
      id: saleId,
      receiptNo: docNo('R', await nextNo('receipt')),
      lines: wo.lines.map((l) => ({ productId: l.kind === 'part' ? l.refId : null, name: l.name, qty: l.qty, unitPrice: l.unitPrice, serial: '', kind: l.kind })),
      payments: wo.deposit ? [{ method: 'cash', amount: wo.deposit, ref: 'Deposit' }, ...payments] : payments,
      subtotal: totals.total,
      discount,
      total,
      change: st.change,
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
  const s = { id: uid(), staffId, openedAt: nowISO(), closedAt: null, openingCash, countedCash: null };
  await db.shifts.add(s);
  await logOutbox('open_shift', s);
  return s;
}

export async function closeShift(id: ID, countedCash: Centavos) {
  await db.shifts.update(id, { closedAt: nowISO(), countedCash });
  await logOutbox('close_shift', { id, countedCash });
}

// ---------- Labour split ----------

/** Owner override of the mechanic's share on one job (e.g. 100 when it is the mechanic's own customer). */
export async function setJobLaborShare(id: ID, pct: number | null) {
  await db.workOrders.update(id, { laborSharePct: pct });
  await logOutbox('set_job_labor_share', { id, pct });
}

// ---------- Cash flow ----------

async function addEntry(e: Omit<CashEntry, 'id' | 'date' | 'staffId'> & { date?: string; staffId?: ID | null }) {
  if (!(e.amount > 0)) throw new Error('Amount must be more than zero');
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
  const row: PlannedExpense = { ...e, id: e.id ?? uid() };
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
