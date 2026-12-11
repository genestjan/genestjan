// Purchase orders, bills per payment term, payBill, PO cancel.
import { db } from '@/data/db';
import * as A from '@/data/actions';
import { upcomingOutflows } from '@/domain/cashflow';
import { freshDb, bySku, supplier, lvl } from './_fx';

const DAY = 86_400_000;
beforeEach(async () => {
  await freshDb();
});

async function po(terms: 'cash_on_order' | 'cash_on_delivery' | 'net30' | 'net60', qty = 10, unitCost = 10_000) {
  const s = await supplier(terms);
  const pad = await bySku('BP-RES');
  const p = await A.createPO(s.id, [{ productId: pad.id, qty, unitCost }], 2);
  return { s, pad, p };
}

describe('bills per payment term (expected to pass)', () => {
  it('OK-TERMS: cash_on_order billed in full on send, COD/net30/net60 billed per receipt with the right due dates', async () => {
    // cash_on_order
    const a = await po('cash_on_order');
    await A.setPOStatus(a.p.id, 'sent');
    let bills = await db.bills.where('poId').equals(a.p.id).toArray();
    expect(bills.map((b) => b.amount)).toEqual([100_000]);
    await A.receivePO(a.p.id, [{ productId: a.pad.id, qty: 4 }]);
    await A.receivePO(a.p.id, [{ productId: a.pad.id, qty: 6 }]);
    bills = await db.bills.where('poId').equals(a.p.id).toArray();
    expect(bills.length).toBe(1);

    for (const [terms, days] of [['cash_on_delivery', 0], ['net30', 30], ['net60', 60]] as const) {
      const x = await po(terms);
      await A.setPOStatus(x.p.id, 'sent');
      expect(await db.bills.where('poId').equals(x.p.id).count()).toBe(0);
      const t0 = Date.now();
      await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 4 }]);
      await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 6 }]);
      const bs = await db.bills.where('poId').equals(x.p.id).toArray();
      expect(bs.map((b) => b.amount).sort()).toEqual([40_000, 60_000]);
      for (const b of bs) expect(Math.abs(new Date(b.dueDate).getTime() - (t0 + days * DAY))).toBeLessThan(60_000);
      expect((await db.purchaseOrders.get(x.p.id))!.status).toBe('received');
    }
  });

  it('OK-PAYBILL: overpaying a bill is refused, partial then final payment closes it', async () => {
    const x = await po('cash_on_delivery');
    await A.setPOStatus(x.p.id, 'sent');
    await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 10 }]);
    const b = (await db.bills.toArray())[0];
    await A.payBill(b.id, 40_000, 'cash');
    expect((await db.bills.get(b.id))!.status).toBe('partial');
    await expect(A.payBill(b.id, 60_001, 'cash')).rejects.toThrow(/more than/);
    await Promise.allSettled([A.payBill(b.id, 60_000, 'cash'), A.payBill(b.id, 60_000, 'cash')]);
    const after = (await db.bills.get(b.id))!;
    expect({ paid: after.paid, status: after.status, outs: await db.cashEntries.count() }).toEqual({ paid: 100_000, status: 'paid', outs: 2 });
  });
});

describe('PO cancel and status guards', () => {
  it('BUG-PO-1: cancelling a sent cash_on_order PO whose bill was part paid leaves the rest as an open bill in the forecast', async () => {
    const x = await po('cash_on_order'); // P1,000
    await A.setPOStatus(x.p.id, 'sent');
    const b = (await db.bills.toArray())[0];
    await A.payBill(b.id, 40_000, 'cash'); // P400 down payment
    await A.setPOStatus(x.p.id, 'cancelled'); // UI offers Cancel while status is 'sent'
    const due = upcomingOutflows(await db.bills.toArray(), [], 30).reduce((s, o) => s + o.amount, 0);
    expect(due).toBe(0); // order is cancelled, nothing more should be owed
  });

  it('BUG-PO-2: "Mark as sent" twice (double tap) creates two cash_on_order bills', async () => {
    const x = await po('cash_on_order');
    await Promise.all([A.setPOStatus(x.p.id, 'sent'), A.setPOStatus(x.p.id, 'sent')]);
    expect(await db.bills.where('poId').equals(x.p.id).count()).toBe(1);
  });

  it('BUG-PO-3: cancelling a partially received PO deletes the unpaid bill for goods already in the warehouse (action level)', async () => {
    const x = await po('net30');
    await A.setPOStatus(x.p.id, 'sent');
    await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 4 }]); // P400 of goods arrived
    await A.setPOStatus(x.p.id, 'cancelled');
    const owed = (await db.bills.where('poId').equals(x.p.id).toArray()).reduce((s, b) => s + b.amount - b.paid, 0);
    expect(owed).toBe(40_000);
  });

  it('BUG-PO-4: receivePO accepts a cancelled PO and revives it; a draft cash_on_order PO received never gets a bill (action level)', async () => {
    const x = await po('net30');
    await A.setPOStatus(x.p.id, 'cancelled');
    let threw = false;
    try {
      await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 2 }]);
    } catch {
      threw = true;
    }
    const y = await po('cash_on_order');
    // A draft order cannot be received (it has not been sent); sending it makes the bill, once.
    await expect(A.receivePO(y.p.id, [{ productId: y.pad.id, qty: 10 }])).rejects.toThrow();
    await A.setPOStatus(y.p.id, 'sent');
    await A.receivePO(y.p.id, [{ productId: y.pad.id, qty: 10 }]);
    expect({
      cancelledReceiveRefused: threw,
      cancelledStatus: (await db.purchaseOrders.get(x.p.id))!.status,
      draftCooBills: await db.bills.where('poId').equals(y.p.id).count(),
    }).toEqual({ cancelledReceiveRefused: true, cancelledStatus: 'cancelled', draftCooBills: 1 });
  });

  it('BUG-PO-5: receivePO accepts more than the ordered qty (action level)', async () => {
    const x = await po('cash_on_delivery', 2, 10_000);
    await A.setPOStatus(x.p.id, 'sent');
    let threw = false;
    try {
      await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 5 }]);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  it('BUG-PO-6: createPO accepts qty 0, negative qty and fractional qty', async () => {
    const s = await supplier('net30');
    const pad = await bySku('BP-RES');
    const bad: number[] = [];
    for (const qty of [0, -3, 1.5]) {
      try {
        await A.createPO(s.id, [{ productId: pad.id, qty, unitCost: 10_000 }], 1);
        bad.push(qty);
      } catch {
        /* refused: good */
      }
    }
    expect(bad).toEqual([]);
  });

  it('INFO: warehouse stock after a normal receipt matches the movements', async () => {
    const x = await po('net30');
    const before = (await lvl(x.pad.id, 'WAREHOUSE')).quantity;
    await A.setPOStatus(x.p.id, 'sent');
    await A.receivePO(x.p.id, [{ productId: x.pad.id, qty: 10 }]);
    expect((await lvl(x.pad.id, 'WAREHOUSE')).quantity).toBe(before + 10);
  });
});

describe('supplier reliability day boundary', () => {
  it('BUG-TZ-6: reliabilityFrom scores a PO expected 07:00 and received 10:00 the same Manila day as late', async () => {
    const { reliabilityFrom } = await import('@/domain/po');
    const p = { status: 'received', expectedDate: new Date('2026-12-01T07:00:00').toISOString(), receivedDate: new Date('2026-12-01T10:00:00').toISOString() } as any;
    expect(reliabilityFrom([p])).toBe(1);
  });
});
