import { describe, it, expect, beforeEach } from 'vitest';
import { useTestDb, db } from './db';
import { seedIfEmpty } from './seed';
import * as A from './actions';
import * as S from './salesActions';
import { exportBackup, restoreBackup } from './settingsActions';
import { levelId } from '@/domain/stock';
import { balances } from '@/domain/cashflow';
import { mechanicBalances } from '@/domain/labor';
import { refundAmount, refundLabor, canVoidNow } from '@/domain/refunds';
import { reading } from '@/screens/pos/helpers';
import { mechanicLabor, summariseSales, topProducts } from '@/screens/reports/calc';
import type { Account, Sale } from '@/domain/types';

let n = 0;
beforeEach(async () => {
  useTestDb('sa' + n++);
  await seedIfEmpty();
});

const bySku = async (sku: string) => (await db.products.where('sku').equals(sku).first())!;
const lvl = async (pid: string, loc: 'STORE' | 'WAREHOUSE' = 'STORE') => (await db.stock.get(levelId(pid, loc)))!;
const owner = async () => (await db.staff.where('role').equals('owner').first())!;
const cashier = async () => (await db.staff.where('role').equals('cashier').first())!;
const ACCTS: Account[] = (['cash', 'gcash', 'maya', 'bank'] as const).map((id) => ({ id, name: id, openingBalance: 100_000, openingDate: '2000-01-01T00:00:00.000Z' }));
const books = async () => balances(ACCTS, await db.sales.toArray(), await db.cashEntries.toArray(), await db.refunds.toArray());
const drawer = async (shiftId: string) => {
  const sh = (await db.shifts.get(shiftId))!;
  return reading(sh, await db.sales.toArray(), await db.cashEntries.toArray(), await db.refunds.toArray());
};

/** A billed repair: labour + 2 pads, deposit 10,000 in cash, the rest in cash. */
async function billedRepair(deposit = 10_000, discount = 0) {
  const pads = await bySku('BP-RES');
  const svc = (await db.services.toArray()).find((s) => s.name === 'Brake Pad Replacement')!;
  const cust = (await db.customers.toArray())[0];
  const mech = (await db.staff.where('role').equals('mechanic').first())!;
  const est = await A.saveEstimate({
    customerId: cust.id, bikeId: null, status: 'draft', complaint: 'Brakes',
    lines: [
      { id: 'l1', kind: 'labor', refId: svc.id, name: svc.name, qty: 1, unitPrice: 50_000, durationMins: 30 },
      { id: 'l2', kind: 'part', refId: pads.id, name: pads.name, qty: 2, unitPrice: pads.price, durationMins: 0 },
    ],
  });
  const wo = await A.approveEstimateToJob(est.id, { mechanicId: mech.id, bay: 'Bay 1', start: '2026-12-01T01:00:00Z' }, deposit);
  for (const s of ['checked_in', 'in_repair', 'quality_check', 'ready'] as const) await A.setJobStatus(wo.id, s);
  const total = 50_000 + pads.price * 2 - discount;
  const sale = await A.completeRepairBilling(wo.id, total - deposit > 0 ? [{ method: 'cash', amount: total - deposit, ref: '' }] : [], discount);
  return { sale, wo, pads, mech };
}

describe('voidSale', () => {
  it('puts stock back, pays the money back per account, and the books and the drawer end where they started', async () => {
    const o = await owner();
    const shift = await A.openShift(o.id, 200_000);
    const p = await bySku('CH-KMC-11');
    const before = (await lvl(p.id)).quantity;
    const books0 = await books();
    const drawer0 = await drawer(shift.id);
    // Split: GCash part, cash with change.
    const sale = await A.recordSale({
      lines: [{ productId: p.id, qty: 2, unitPrice: p.price }], discount: 0, staffId: o.id, shiftId: shift.id,
      payments: [{ method: 'gcash', amount: 50_000, ref: 'g' }, { method: 'cash', amount: p.price * 2, ref: '' }],
    });
    expect((await lvl(p.id)).quantity).toBe(before - 2);
    const v = await S.voidSale(sale.id, { reason: 'Rang up twice', role: 'owner', staffId: o.id, shiftId: shift.id });
    expect(v.voided && v.voidedAt && v.voidReason).toBeTruthy();
    expect((await lvl(p.id)).quantity).toBe(before);
    const back = (await db.movements.where('refId').equals(sale.id).toArray()).filter((m) => m.reason === 'return');
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ to: 'STORE', qty: 2 });
    const entries = (await db.cashEntries.where('refId').equals(sale.id).toArray()).sort((a, b) => a.accountId.localeCompare(b.accountId));
    expect(entries.map((e) => [e.accountId, e.amount, e.direction, e.category, e.refType])).toEqual([
      ['cash', p.price * 2 - 50_000, 'out', 'adjustment', 'void'],
      ['gcash', 50_000, 'out', 'adjustment', 'void'],
    ]);
    expect(await books()).toEqual(books0);
    const d = await drawer(shift.id);
    expect(d.expectedCash).toBe(drawer0.expectedCash);
    expect(d.sales).toBe(0);
    expect(d.voids).toBe(1);
    // One outbox row for the whole void, with the ids of what it made.
    const row = (await db.outbox.toArray()).find((r) => r.action === 'void_sale')!;
    const pl = row.payload as { movements: { id: string }[]; entries: { id: string }[] };
    expect(pl.movements.map((m) => m.id)).toEqual(back.map((m) => m.id));
    expect(pl.entries.map((e) => e.id).sort()).toEqual(entries.map((e) => e.id).sort());
    expect((await db.outbox.toArray()).some((r) => r.action === 'add_cash_entry')).toBe(false);
    await expect(S.voidSale(sale.id, { reason: 'again', role: 'owner' })).rejects.toThrow(/already voided/);
  });

  it('a voided bundle returns every part', async () => {
    const kit = await bySku('KIT-TUNE');
    const pads = await bySku('BP-RES');
    const before = (await lvl(pads.id)).quantity;
    const sale = await A.recordSale({ lines: [{ productId: kit.id, qty: 1, unitPrice: kit.price }], payments: [{ method: 'cash', amount: kit.price, ref: '' }], discount: 0 });
    await S.voidSale(sale.id, { reason: 'Wrong kit', role: 'owner' });
    expect((await lvl(pads.id)).quantity).toBe(before);
  });

  it('a voided repair bill puts the job back to Ready with its parts held again and the deposit still with the job', async () => {
    const { sale, wo, pads, mech } = await billedRepair(10_000);
    const books0Sale = await books();
    const lv = await lvl(pads.id);
    await S.voidSale(sale.id, { reason: 'Billed the wrong job', role: 'owner' });
    const job = (await db.workOrders.get(wo.id))!;
    expect(job.status).toBe('ready');
    expect(job.deposit).toBe(10_000);
    const after = await lvl(pads.id);
    expect(after.quantity).toBe(lv.quantity + 2);
    expect(after.reserved).toBe(lv.reserved + 2);
    // Only the part paid today goes back out; the deposit is not touched.
    const entries = await db.cashEntries.where('refId').equals(sale.id).toArray();
    expect(entries.reduce((t, e) => t + e.amount, 0)).toBe(sale.total - 10_000);
    const bal = await books();
    expect(bal.cash).toBe(books0Sale.cash - (sale.total - 10_000));
    // Labour no longer counts for the mechanic; the snapshot itself is unchanged.
    expect(mechanicBalances(await db.sales.toArray(), []).get(mech.id)?.earned ?? 0).toBe(0);
    expect((await db.sales.get(sale.id))!.labor).toEqual(sale.labor);
    // It can be billed again.
    const again = await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: sale.total - 10_000, ref: '' }]);
    expect(again.total).toBe(sale.total);
  });

  it('a voided repair bill can cancel the job instead; the parts stay on the shelf, unheld', async () => {
    const { sale, wo, pads } = await billedRepair(10_000);
    const lv = await lvl(pads.id);
    await S.voidSale(sale.id, { reason: 'Customer changed their mind', role: 'owner', jobStatus: 'cancelled' });
    expect((await db.workOrders.get(wo.id))!.status).toBe('cancelled');
    expect((await lvl(pads.id)).reserved).toBe(lv.reserved);
    // Now the deposit can be handed back, once.
    const books0 = await books();
    const e = await S.refundDeposit(wo.id, { role: 'owner' });
    expect(e).toMatchObject({ amount: 10_000, direction: 'out', refType: 'deposit' });
    expect((await books()).cash).toBe(books0.cash - 10_000);
    expect((await db.workOrders.get(wo.id))!.deposit).toBe(0);
    await expect(S.refundDeposit(wo.id, { role: 'owner' })).rejects.toThrow(/no deposit/);
  });

  it('a cashier needs the owner PIN and can only void a sale from the open shift', async () => {
    const c = await cashier();
    const shift = await A.openShift(c.id, 0);
    const p = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0, shiftId: shift.id });
    await expect(S.voidSale(sale.id, { reason: 'x', role: 'cashier', shiftId: shift.id })).rejects.toThrow(/owner to type their PIN/);
    await expect(S.voidSale(sale.id, { reason: 'x', role: 'cashier', shiftId: shift.id, ownerPin: '9999' })).rejects.toThrow(/not right/);
    await expect(S.voidSale(sale.id, { reason: 'x', role: 'cashier', shiftId: 'another', ownerPin: '1234' })).rejects.toThrow(/open now/);
    await expect(S.voidSale(sale.id, { reason: 'x', role: 'mechanic', shiftId: shift.id, ownerPin: '1234' })).rejects.toThrow(/owner or a cashier/);
    await expect(S.voidSale(sale.id, { reason: ' ', role: 'owner' })).rejects.toThrow(/reason/);
    await S.voidSale(sale.id, { reason: 'Wrong item', role: 'cashier', shiftId: shift.id, ownerPin: '1234' });
    const row = (await db.outbox.toArray()).find((r) => r.action === 'void_sale')!;
    expect((row.payload as { ownerPin: string }).ownerPin).toBe('1234');
  });

  it('a void the cloud refused for its PIN can be sent again with the PIN typed again', async () => {
    const c = await cashier();
    const shift = await A.openShift(c.id, 0);
    const p = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0, shiftId: shift.id });
    await S.voidSale(sale.id, { reason: 'Wrong item', role: 'cashier', shiftId: shift.id, ownerPin: '1234' });
    const row = (await db.outbox.toArray()).find((r) => r.action === 'void_sale')!;
    await db.outbox.update(row.id!, { error: 'The owner PIN is missing or not right', payload: { ...(row.payload as object), ownerPin: '9' } });
    await expect(S.resendVoidWithPin(row.id!, '5555')).rejects.toThrow(/not right/);
    await S.resendVoidWithPin(row.id!, '1234');
    const after = (await db.outbox.get(row.id!))!;
    expect(after.error).toBeNull();
    expect((after.payload as { ownerPin: string }).ownerPin).toBe('1234');
  });

  it('on a staff phone with no PINs the PIN is passed on for the cloud to check, but an empty one never passes', async () => {
    await db.staff.toCollection().modify({ pin: '' });
    expect(await S.devicePinsKnown()).toBe(false);
    await expect(S.checkApproval({ role: 'cashier', ownerPin: '' })).rejects.toThrow(/PIN/);
    expect(await S.checkApproval({ role: 'cashier', ownerPin: '4321' })).toBe('4321');
  });
});

describe('refundSale', () => {
  it('partial then full refund: stock back, money out, reports and drawer net of refunds, never more than the total', async () => {
    const o = await owner();
    const shift = await A.openShift(o.id, 100_000);
    const p = await bySku('CH-KMC-11');
    const q = await bySku('BP-RES');
    const before = (await lvl(p.id)).quantity;
    const sale = await A.recordSale({
      lines: [{ productId: p.id, qty: 3, unitPrice: 10_001 }, { productId: q.id, qty: 1, unitPrice: 20_000 }], discount: 1_000, shiftId: shift.id,
      payments: [{ method: 'cash', amount: 49_003, ref: '' }],
    });
    const drawer0 = (await drawer(shift.id)).expectedCash;
    const books0 = await books();
    const r1 = await S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 1 }], accountId: 'cash', reason: 'Wrong size', restock: true, role: 'owner', staffId: o.id, shiftId: shift.id });
    expect(r1.refundNo).toMatch(/^RF-/);
    expect(r1.amount).toBe(Math.round((10_001 * 49_003) / 50_003));
    expect((await lvl(p.id)).quantity).toBe(before - 2);
    expect((await drawer(shift.id)).expectedCash).toBe(drawer0 - r1.amount);
    expect((await books()).cash).toBe(books0.cash - r1.amount);
    await expect(S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 3 }], accountId: 'cash', reason: 'x', restock: true, role: 'owner' })).rejects.toThrow(/Only 2/);
    const padsBefore = (await lvl(q.id)).quantity;
    const r2 = await S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 2 }, { lineIndex: 1, qty: 1 }], accountId: 'gcash', reason: 'All back', restock: false, role: 'owner' });
    expect(r1.amount + r2.amount).toBe(sale.total);
    // Not restocked: the pads stay off the shelf.
    expect((await lvl(q.id)).quantity).toBe(padsBefore);
    expect(await db.movements.where('refId').equals(r2.id).count()).toBe(0);
    expect((await lvl(p.id)).quantity).toBe(before - 2);
    await expect(S.refundSale(sale.id, { lines: [{ lineIndex: 1, qty: 1 }], accountId: 'cash', reason: 'x', restock: true, role: 'owner' })).rejects.toThrow(/Only 0/);
    await expect(S.voidSale(sale.id, { reason: 'x', role: 'owner' })).rejects.toThrow(/has a refund/);

    const products = new Map((await db.products.toArray()).map((x) => [x.id, x]));
    const sum = summariseSales([sale], products, [r1, r2]);
    expect(sum.net).toBe(0);
    expect(sum.refunded).toBe(sale.total);
    expect(sum.parts).toBe(0);
    expect(sum.byMethod.cash + sum.byMethod.gcash).toBe(0);
    expect(topProducts([sale], products, 8, [r1, r2])).toEqual([]);
    const outRow = (await db.outbox.toArray()).filter((r) => r.action === 'refund_sale');
    expect(outRow).toHaveLength(2);
  });

  it('refunds and deposit hand-backs are for the owner only', async () => {
    const p = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0 });
    await expect(S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 1 }], accountId: 'cash', reason: 'x', restock: true, role: 'cashier', ownerPin: '1234' })).rejects.toThrow(/Only the owner/);
    await expect(S.refundDeposit('any', { role: 'cashier', ownerPin: '1234' })).rejects.toThrow(/Only the owner/);
    const r = await S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 1 }], accountId: 'cash', reason: 'x', restock: true, role: 'owner' });
    const row = (await db.outbox.toArray()).find((x) => x.action === 'refund_sale')!;
    expect(row.payload).not.toHaveProperty('ownerPin');
    expect(r.amount).toBe(p.price);
  });

  it('a refunded frame can be sold again', async () => {
    const bike = await bySku('BK-MTB-275');
    const sale = await A.recordSale({ lines: [{ productId: bike.id, qty: 1, unitPrice: bike.price, serial: 'SN-77' }], payments: [{ method: 'cash', amount: bike.price, ref: '' }], discount: 0 });
    await expect(A.recordSale({ lines: [{ productId: bike.id, qty: 1, unitPrice: bike.price, serial: 'sn-77' }], payments: [{ method: 'cash', amount: bike.price, ref: '' }], discount: 0 })).rejects.toThrow(/already sold/);
    await S.refundSale(sale.id, { lines: [{ lineIndex: 0, qty: 1 }], accountId: 'cash', reason: 'Returned', restock: true, role: 'owner' });
    const again = await A.recordSale({ lines: [{ productId: bike.id, qty: 1, unitPrice: bike.price, serial: 'SN-77' }], payments: [{ method: 'cash', amount: bike.price, ref: '' }], discount: 0 });
    expect(again.lines[0].serial).toBe('SN-77');
  });

  it('refunding labour cuts the mechanic share by a negative adjustment; the snapshot is never edited', async () => {
    const { sale, mech } = await billedRepair(0, 2_000);
    const snap = sale.labor!;
    const labourIdx = sale.lines.findIndex((l) => l.kind === 'labor');
    const r = await S.refundSale(sale.id, { lines: [{ lineIndex: labourIdx, qty: 1 }], accountId: 'cash', reason: 'Redo was free', restock: false, role: 'owner' });
    expect(r.labor).toEqual({ mechanicId: mech.id, pct: snap.pct, net: -snap.net, mechanic: -snap.mechanic, shop: -snap.shop });
    expect((await db.sales.get(sale.id))!.labor).toEqual(snap);
    const bal = mechanicBalances(await db.sales.toArray(), [], await db.refunds.toArray());
    expect(bal.get(mech.id)!.earned).toBe(0);
    const rows = mechanicLabor(await db.sales.toArray(), [], new Date(0), new Date(Date.now() + 1000), await db.refunds.toArray());
    expect(rows.find((x) => x.mechanicId === mech.id)).toMatchObject({ net: 0, mechanic: 0, shop: 0, due: 0 });
  });
});

describe('refund maths', () => {
  const sale = { subtotal: 30_000, total: 29_999, lines: [
    { productId: 'a', name: 'A', qty: 3, unitPrice: 10_000, serial: '', kind: 'labor' as const },
  ], labor: { mechanicId: 'm', pct: 65, net: 29_999, mechanic: 19_499, shop: 10_500 } } as unknown as Sale;
  it('three partial refunds of one each add up to the total and the share exactly', () => {
    const lines: { lineIndex: number; qty: number }[][] = [];
    let money = 0;
    let mech = 0;
    for (let i = 0; i < 3; i++) {
      const pick = [{ lineIndex: 0, qty: 1 }];
      money += refundAmount(sale, lines.map((l) => ({ lines: l.map((x) => ({ ...x })) })) as never, pick);
      mech += refundLabor(sale, lines.map((l) => ({ lines: l })) as never, pick)!.mechanic;
      lines.push(pick);
    }
    expect(money).toBe(29_999);
    expect(mech).toBe(-19_499);
  });

  it('who may void when', () => {
    const s = { shiftId: 'sh1', createdAt: new Date().toISOString(), voided: false };
    expect(canVoidNow(s, { role: 'owner', openShiftId: null })).toBe(true);
    expect(canVoidNow(s, { role: 'cashier', openShiftId: 'sh1' })).toBe(true);
    expect(canVoidNow(s, { role: 'cashier', openShiftId: 'sh2' })).toBe(false);
    expect(canVoidNow({ ...s, shiftId: null }, { role: 'cashier', openShiftId: null })).toBe(true);
    expect(canVoidNow({ ...s, shiftId: null, createdAt: '2020-01-01T00:00:00Z' }, { role: 'cashier', openShiftId: null })).toBe(false);
    expect(canVoidNow({ ...s, voided: true }, { role: 'owner', openShiftId: null })).toBe(false);
  });
});

describe('backups', () => {
  it('carry the refunds and never the owner PIN of a queued void', async () => {
    const c = await cashier();
    const shift = await A.openShift(c.id, 0);
    const p = await bySku('CH-KMC-11');
    const a = await A.recordSale({ lines: [{ productId: p.id, qty: 2, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price * 2, ref: '' }], discount: 0, shiftId: shift.id });
    await S.refundSale(a.id, { lines: [{ lineIndex: 0, qty: 1 }], accountId: 'cash', reason: 'x', restock: true, role: 'owner' });
    const b = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0, shiftId: shift.id });
    await S.voidSale(b.id, { reason: 'x', role: 'cashier', shiftId: shift.id, ownerPin: '1234' });
    const backup = await exportBackup();
    expect(backup.tables.refunds).toHaveLength(1);
    const voidRow = (backup.tables.outbox as { action: string; payload: { ownerPin: unknown } }[]).find((r) => r.action === 'void_sale')!;
    expect(voidRow.payload.ownerPin).toBeNull();
    expect((await db.outbox.toArray()).find((r) => r.action === 'void_sale')!.payload).toMatchObject({ ownerPin: '1234' });
    await db.refunds.clear();
    await restoreBackup(backup);
    expect(await db.refunds.count()).toBe(1);
  });
});

describe('needs review', () => {
  it('marking a flagged sale checked is recorded once and queued for the cloud', async () => {
    const p = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0 });
    await db.sales.update(sale.id, { reviewStock: true, reviewNote: 'stock of chain went below zero' });
    const o = await owner();
    await S.markSaleReviewed(sale.id, o.id);
    await S.markSaleReviewed(sale.id, o.id);
    expect((await db.sales.get(sale.id))!.reviewedBy).toBe(o.id);
    expect((await db.outbox.toArray()).filter((r) => r.action === 'mark_sale_reviewed')).toHaveLength(1);
  });
});
