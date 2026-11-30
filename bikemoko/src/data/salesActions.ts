// Voids, refunds, deposit refunds and the Needs review list. Each runs in one transaction and queues ONE outbox row
// (void_sale, refund_sale, refund_deposit, mark_sale_reviewed) carrying the ids of every movement and cash book row
// it made, so the cloud writes the same rows with the same ids (see supabase/schema.sql v5).
import { db, nextNo } from './db';
import { LedgerTx, expandBundles, levelId } from '@/domain/stock';
import { saleInflowsOf } from '@/domain/cashflow';
import { canVoidNow, checkPicks, refundAmount, refundLabor, type RefundPick } from '@/domain/refunds';
import { docNo, nowISO, uid } from '@/domain/util';
import type { AccountId, CashEntry, ID, Refund, Role, Sale, StockMovement, WorkOrder } from '@/domain/types';

const TABLES = () => [db.sales, db.refunds, db.stock, db.movements, db.workOrders, db.cashEntries, db.outbox, db.products, db.counters];

async function logOutbox(action: string, payload: unknown) {
  await db.outbox.add({ action, payload, createdAt: nowISO(), syncedAt: null, error: null });
}

async function snapshot(productIds: ID[]) {
  const ids = [...new Set(productIds)].flatMap((p) => [levelId(p, 'STORE'), levelId(p, 'WAREHOUSE')]);
  return (await db.stock.bulkGet(ids)).filter((x) => !!x);
}

async function commit(tx: LedgerTx) {
  await db.stock.bulkPut(tx.changed());
  await db.movements.bulkAdd(tx.movements);
}

const ACCOUNTS: AccountId[] = ['cash', 'gcash', 'maya', 'bank'];

export interface Approval {
  /** Role of the person using the device. */
  role: Role;
  /** Staff member doing it. */
  staffId?: ID | null;
  /** The open shift on this device. */
  shiftId?: ID | null;
  /** Cashier only: the owner's PIN, typed by the owner on this device. */
  ownerPin?: string;
}

/**
 * The owner may always go ahead. A cashier needs the owner to type their PIN on the device.
 * Where this device holds the owner's PIN it is checked here; a staff phone holds no PINs, so the cloud checks it
 * when the change is sent (a wrong PIN is refused there and shows in Needs review). An empty PIN never passes.
 * Returns the PIN to send to the cloud, or null for the owner.
 */
export async function checkApproval(a: Approval): Promise<string | null> {
  if (a.role === 'owner') return null;
  if (a.role !== 'cashier') throw new Error('Only the owner or a cashier can do this');
  const pin = (a.ownerPin ?? '').trim();
  if (!/^\d{4,6}$/.test(pin)) throw new Error('Ask the owner to type their PIN');
  const owners = (await db.staff.where('role').equals('owner').toArray()).filter((s) => s.active && !!s.pin);
  if (owners.length && !owners.some((o) => o.pin === pin)) throw new Error('That owner PIN is not right');
  return pin;
}

/** Refunds after the fact and deposit hand-backs are the owner's (the cloud checks the same: refund_sale, refund_deposit). */
function ownerOnly(role: Role) {
  if (role !== 'owner') throw new Error('Only the owner can give a refund. Ask the owner.');
}

/** Does this device hold an owner PIN it can check against? */
export async function devicePinsKnown(): Promise<boolean> {
  return (await db.staff.where('role').equals('owner').toArray()).some((s) => s.active && !!s.pin);
}

/** Deposit still held for a job, from this device's cash book. Null when the cash book has no deposit row for it. */
async function depositHeld(jobId: ID): Promise<number | null> {
  const rows = (await db.cashEntries.where('refId').equals(jobId).toArray()).filter((e) => e.refType === 'deposit');
  if (!rows.length) return null;
  return rows.reduce((t, e) => t + (e.direction === 'in' ? e.amount : -e.amount), 0);
}

// ---------- Void ----------

export interface VoidInput extends Approval {
  reason: string;
  /** Repair bills only: the job goes back to Ready (default) or is cancelled. */
  jobStatus?: 'ready' | 'cancelled';
}

/**
 * Undo a sale made by mistake: every item goes back to where it left, the money taken is paid back out of each account
 * it came into (one cash book row per account), and a repair job goes back to Ready (its parts held again) or is cancelled.
 * The labour share stops counting because the sale is voided; its snapshot is left as it was.
 */
export async function voidSale(saleId: ID, input: VoidInput): Promise<Sale> {
  const reason = input.reason.trim();
  if (!reason) throw new Error('Type the reason for the void');
  const pin = await checkApproval(input);
  return db.transaction('rw', TABLES(), async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new Error('Sale not found');
    if (sale.voided) throw new Error(`${sale.receiptNo} is already voided`);
    if (!canVoidNow(sale, { role: input.role, openShiftId: input.shiftId ?? null })) {
      throw new Error('A cashier can only void a sale from the shift that is open now. Ask the owner.');
    }
    if (await db.refunds.where('saleId').equals(saleId).count()) throw new Error(`${sale.receiptNo} has a refund, so it cannot be voided. Refund the rest instead.`);
    const at = nowISO();
    const note = `Void ${sale.receiptNo}`;

    // Stock goes back exactly as it left: the sale's own movements (bundles already expanded, right location).
    const out = (await db.movements.where('refId').equals(saleId).toArray()).filter((m) => (m.reason === 'sale' || m.reason === 'repair') && m.from);
    const back: { productId: ID; to: StockMovement['from']; qty: number }[] = out.length
      ? out.map((m) => ({ productId: m.productId, to: m.from, qty: m.qty }))
      : await linesToStock(sale);
    const wo = sale.workOrderId ? await db.workOrders.get(sale.workOrderId) : undefined;
    const tx = new LedgerTx(await snapshot([...back.map((b) => b.productId), ...(wo?.lines.filter((l) => l.kind === 'part').map((l) => l.refId) ?? [])]));
    for (const b of back) tx.in(b.productId, b.to ?? 'STORE', b.qty, { reason: 'return', refId: saleId, staffId: input.staffId, note });

    const jobStatus = input.jobStatus ?? 'ready';
    if (wo) {
      const patch: Partial<WorkOrder> = { status: jobStatus };
      if (jobStatus === 'ready') {
        // Hold the parts for the job again. A part someone else has taken in the meantime is flagged short instead.
        patch.lines = wo.lines.map((l) => {
          if (l.kind !== 'part') return l;
          try {
            tx.reserve(l.refId, 'STORE', l.qty);
            const { short: _s, ...rest } = l;
            return rest;
          } catch {
            return { ...l, short: true };
          }
        });
      }
      const held = await depositHeld(wo.id);
      if (held !== null) patch.deposit = Math.max(0, held);
      await db.workOrders.update(wo.id, patch);
    }

    const entries: CashEntry[] = saleInflowsOf(sale, at).map((f) => ({
      id: uid(), date: at, direction: 'out', accountId: f.accountId, amount: f.amount, category: 'adjustment', refType: 'void', refId: saleId,
      note: `${note}: ${reason}`, staffId: input.staffId ?? null,
    }));
    await commit(tx);
    if (entries.length) await db.cashEntries.bulkAdd(entries);
    const patch = { voided: true, voidedAt: at, voidedBy: input.staffId ?? null, voidReason: reason };
    await db.sales.update(saleId, patch);
    await logOutbox('void_sale', {
      saleId, workOrderId: sale.workOrderId, reason, jobStatus: wo ? jobStatus : null, voidedAt: at, staffId: input.staffId ?? null,
      movements: tx.movements, entries: entries.map((e) => ({ id: e.id, accountId: e.accountId, amount: e.amount })), ownerPin: pin,
    });
    return { ...sale, ...patch };
  });
}

/** Older data without the sale's movements: the part lines, bundles opened up, from the Store. */
async function linesToStock(sale: Sale) {
  const all = new Map((await db.products.toArray()).map((p) => [p.id, p]));
  const parts = sale.lines.filter((l) => l.kind === 'part' && l.productId && all.has(l.productId)).map((l) => ({ productId: l.productId!, qty: l.qty }));
  return expandBundles(parts, all).map((p) => ({ ...p, to: 'STORE' as const }));
}

// ---------- Refund ----------

export interface RefundInput extends Approval {
  lines: RefundPick[];
  accountId: AccountId;
  reason: string;
  /** Put refunded goods back on the Store shelf (false for damaged goods). */
  restock: boolean;
}

/**
 * Hand back some or all of a sale after the fact. Makes a refund document (RF-...), takes the money out of the chosen
 * account, puts goods back in the Store when asked, frees serial numbers for resale and, for labour, records a negative
 * adjustment to the mechanic's share. The sale is never edited.
 */
export async function refundSale(saleId: ID, input: RefundInput): Promise<Refund> {
  ownerOnly(input.role);
  const reason = input.reason.trim();
  if (!reason) throw new Error('Type the reason for the refund');
  if (!ACCOUNTS.includes(input.accountId)) throw new Error('Pick where the money comes from');
  return db.transaction('rw', TABLES(), async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new Error('Sale not found');
    if (sale.voided) throw new Error(`${sale.receiptNo} is voided, so there is nothing to refund`);
    const prior = await db.refunds.where('saleId').equals(saleId).toArray();
    const picks = input.lines.filter((l) => l.qty > 0);
    checkPicks(sale, prior, picks);
    const amount = refundAmount(sale, prior, picks);
    const labor = refundLabor(sale, prior, picks);
    const id = uid();
    const refundNo = docNo('RF', await nextNo('refund'));
    const lines = picks.map((p) => {
      const l = sale.lines[p.lineIndex];
      return { lineIndex: p.lineIndex, productId: l.productId, name: l.name, qty: p.qty, unitPrice: l.unitPrice, kind: l.kind, serial: l.serial, ...(l.unitCost != null ? { unitCost: l.unitCost } : {}) };
    });
    const note = `Refund ${refundNo} of ${sale.receiptNo}`;
    let tx = new LedgerTx([]);
    if (input.restock) {
      const all = new Map((await db.products.toArray()).map((p) => [p.id, p]));
      const goods = expandBundles(lines.filter((l) => l.kind === 'part' && l.productId && all.has(l.productId)).map((l) => ({ productId: l.productId!, qty: l.qty })), all);
      tx = new LedgerTx(await snapshot(goods.map((g) => g.productId)));
      for (const g of goods) tx.in(g.productId, 'STORE', g.qty, { reason: 'return', refId: id, staffId: input.staffId, note });
    }
    const at = nowISO();
    const refund: Refund = {
      id, refundNo, saleId, receiptNo: sale.receiptNo, lines, amount, accountId: input.accountId, reason, restock: input.restock, labor,
      customerId: sale.customerId, staffId: input.staffId ?? null, shiftId: input.shiftId ?? null, createdAt: at,
    };
    const entry: CashEntry | null = amount > 0
      ? { id: uid(), date: at, direction: 'out', accountId: input.accountId, amount, category: 'adjustment', refType: 'refund', refId: id, note: `${note}: ${reason}`, staffId: input.staffId ?? null }
      : null;
    await commit(tx);
    await db.refunds.add(refund);
    if (entry) await db.cashEntries.add(entry);
    await logOutbox('refund_sale', { refund, movements: tx.movements, entry: entry && { id: entry.id } });
    return refund;
  });
}

// ---------- Deposit refund ----------

/** A cancelled job that was never billed: hand the whole deposit back. */
export async function refundDeposit(jobId: ID, input: Approval & { accountId?: AccountId }): Promise<CashEntry> {
  ownerOnly(input.role);
  return db.transaction('rw', TABLES(), async () => {
    const wo = await db.workOrders.get(jobId);
    if (!wo) throw new Error('Job not found');
    if (wo.status !== 'cancelled') throw new Error('Cancel the job first, then hand the deposit back');
    if (await db.sales.where('workOrderId').equals(jobId).filter((s) => !s.voided).count()) throw new Error(`${wo.jobNo} was billed. Refund the bill instead.`);
    const held = (await depositHeld(jobId)) ?? wo.deposit;
    if (held <= 0) throw new Error('There is no deposit left to hand back');
    const taken = (await db.cashEntries.where('refId').equals(jobId).toArray()).find((e) => e.refType === 'deposit' && e.direction === 'in');
    const entry: CashEntry = {
      id: uid(), date: nowISO(), direction: 'out', accountId: input.accountId ?? taken?.accountId ?? 'cash', amount: held, category: 'deposit',
      refType: 'deposit', refId: jobId, note: `Deposit returned ${wo.jobNo}`, staffId: input.staffId ?? null,
    };
    await db.cashEntries.add(entry);
    await db.workOrders.update(jobId, { deposit: 0 });
    await logOutbox('refund_deposit', { jobId, entry: { id: entry.id, accountId: entry.accountId, amount: entry.amount, date: entry.date }, staffId: input.staffId ?? null });
    return entry;
  });
}

// ---------- Needs review ----------

/** Owner: this flagged sale was looked at. */
export async function markSaleReviewed(saleId: ID, staffId: ID | null) {
  return db.transaction('rw', [db.sales, db.outbox], async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new Error('Sale not found');
    if (sale.reviewedAt) return;
    const reviewedAt = nowISO();
    await db.sales.update(saleId, { reviewedAt, reviewedBy: staffId });
    await logOutbox('mark_sale_reviewed', { id: saleId, reviewedAt, staffId });
  });
}

/**
 * A cashier's void the cloud refused because the owner PIN was missing or wrong: the owner types it again on this device
 * and the void is sent again. Nothing else about the void changes.
 */
export async function resendVoidWithPin(outboxId: number, ownerPin: string): Promise<void> {
  const pin = ownerPin.trim();
  if (!/^\d{4,6}$/.test(pin)) throw new Error('Ask the owner to type their PIN');
  const owners = (await db.staff.where('role').equals('owner').toArray()).filter((s) => s.active && !!s.pin);
  if (owners.length && !owners.some((o) => o.pin === pin)) throw new Error('That owner PIN is not right');
  await db.transaction('rw', db.outbox, async () => {
    const row = await db.outbox.get(outboxId);
    if (!row || row.action !== 'void_sale' || row.syncedAt) throw new Error('That void is not waiting to be sent');
    await db.outbox.update(outboxId, { payload: { ...(row.payload as object), ownerPin: pin }, error: null, waiting: null } as never);
  });
}

/** Owner: a change the cloud refused was looked at. Stays on this device only. */
export async function markParkedChecked(outboxId: number, staffId: ID | null) {
  await db.outbox.update(outboxId, { reviewedAt: nowISO(), reviewedBy: staffId });
}
