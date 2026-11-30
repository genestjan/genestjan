// BUG-SHIFT and BUG-DEPOSIT: X/Z reading and deposit handling.
import { db } from '@/data/db';
import * as A from '@/data/actions';
import { reading } from '@/screens/pos/helpers';
import { summariseSales } from '@/screens/reports/calc';
import { balances, salesInflows } from '@/domain/cashflow';
import { freshDb, readyJob, bySku, supplier } from './_fx';

beforeEach(async () => {
  await freshDb();
});

describe('X/Z reading (pos/helpers.ts reading)', () => {
  it('BUG-SHIFT-1: a cash deposit taken during the shift is in the drawer but not in expected cash', async () => {
    const owner = (await db.staff.where('role').equals('owner').first())!;
    const shift = await A.openShift(owner.id, 100_000); // P1,000 float
    // Estimate approved during this shift, P500 deposit put in the cash drawer (UI always uses the cash account).
    await readyJob({ laborFee: 80_000, deposit: 50_000 });
    const entries = await db.cashEntries.toArray();
    expect(entries.filter((e) => e.accountId === 'cash' && e.direction === 'in').reduce((s, e) => s + e.amount, 0)).toBe(50_000);
    const sales = await db.sales.where('shiftId').equals(shift.id).toArray();
    const r = reading(shift, sales, await db.cashEntries.toArray());
    // Physically in the drawer: 1,000 float + 500 deposit = 1,500.
    expect(r.expectedCash).toBe(150_000);
  });

  it('BUG-SHIFT-2: a supplier bill paid from the cash drawer during the shift is not taken off expected cash', async () => {
    const owner = (await db.staff.where('role').equals('owner').first())!;
    const shift = await A.openShift(owner.id, 500_000); // P5,000 float
    const s = await supplier('cash_on_delivery');
    const pad = await bySku('BP-RES');
    const po = await A.createPO(s.id, [{ productId: pad.id, qty: 10, unitCost: 18_000 }], 1);
    await A.setPOStatus(po.id, 'sent');
    await A.receivePO(po.id, [{ productId: pad.id, qty: 10 }]);
    const bill = (await db.bills.toArray())[0];
    await A.payBill(bill.id, bill.amount, 'cash', owner.id); // P1,800 out of the drawer
    const r = reading(shift, await db.sales.where('shiftId').equals(shift.id).toArray(), await db.cashEntries.toArray());
    expect(r.expectedCash).toBe(500_000 - 180_000);
  });

  it('GAP-SHIFT-3: a closed shift can be closed again (count and time overwritten); also a second shift opens while one is open', async () => {
    const owner = (await db.staff.where('role').equals('owner').first())!;
    const a = await A.openShift(owner.id, 100_000);
    let secondOpened = true;
    try {
      await A.openShift(owner.id, 100_000);
    } catch {
      secondOpened = false;
    }
    await A.closeShift(a.id, 100_000);
    const firstClose = (await db.shifts.get(a.id))!.closedAt;
    await new Promise((r) => setTimeout(r, 5));
    let reclosed = true;
    try {
      await A.closeShift(a.id, 1); // re-close with a different count
    } catch {
      reclosed = false;
    }
    const after = (await db.shifts.get(a.id))!;
    expect({ secondOpened, reclosed, countedCash: after.countedCash, closedAtUnchanged: after.closedAt === firstClose }).toEqual({
      secondOpened: false,
      reclosed: false,
      countedCash: 100_000,
      closedAtUnchanged: true,
    });
  });
});

describe('Deposits', () => {
  it('OK-DEPOSIT-ONCE: a normal deposit is counted once in cash flow (approve then bill)', async () => {
    await A.saveAccount('cash', 0, '2020-01-01T00:00:00.000Z');
    const wo = await readyJob({ laborFee: 100_000, deposit: 30_000 });
    await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 70_000, ref: '' }]);
    const b = balances(await db.accounts.toArray(), await db.sales.toArray(), await db.cashEntries.toArray());
    expect(b.cash).toBe(100_000);
  });

  it('BUG-DEPOSIT-1: deposit larger than the job total is silently kept (no change, no refund) and sale/cash book disagree', async () => {
    await A.saveAccount('cash', 0, '2020-01-01T00:00:00.000Z');
    // ApproveModal has no cap on the deposit. Job worth P1,500, customer left P2,000.
    const wo = await readyJob({ laborFee: 150_000, deposit: 200_000 });
    const sale = await A.completeRepairBilling(wo.id, []); // due is 0, PayModal lets it through
    const b = balances(await db.accounts.toArray(), await db.sales.toArray(), await db.cashEntries.toArray());
    const sum = summariseSales([sale], new Map());
    const methodTotal = Object.values(sum.byMethod).reduce((a, c) => a + c, 0);
    expect({ total: sale.total, change: sale.change, cashBook: b.cash, reportByMethod: methodTotal, reportNet: sum.net }).toEqual({
      total: 150_000,
      change: 0, // the deposit is capped at the job total when the job is booked, so no excess exists
      cashBook: 150_000,
      reportByMethod: 150_000,
      reportNet: 150_000,
    });
  });

  it('BUG-DEPOSIT-2: deposit then a POS discount that takes the total under the deposit', async () => {
    await A.saveAccount('cash', 0, '2020-01-01T00:00:00.000Z');
    const wo = await readyJob({ laborFee: 100_000, deposit: 100_000 });
    const sale = await A.completeRepairBilling(wo.id, [], 20_000); // P200 discount, total P800, deposit P1,000
    const b = balances(await db.accounts.toArray(), await db.sales.toArray(), await db.cashEntries.toArray());
    expect({ total: sale.total, cashBook: b.cash, change: sale.change }).toEqual({ total: 80_000, cashBook: 80_000, change: 20_000 });
  });

  it('GAP-DEPOSIT-3: cancelling a job keeps its deposit as income with no refund entry', async () => {
    const mechId = (await db.staff.where('role').equals('mechanic').first())!.id;
    const cust = (await db.customers.toArray())[0];
    const est = await A.saveEstimate({ customerId: cust.id, bikeId: null, status: 'draft', complaint: '', lines: [] });
    const wo = await A.approveEstimateToJob(est.id, { mechanicId: mechId, bay: 'Bay 2', start: '2027-07-01T01:00:00.000Z' }, 50_000);
    await A.setJobStatus(wo.id, 'cancelled');
    const net = (await db.cashEntries.toArray()).reduce((s, e) => s + (e.direction === 'in' ? e.amount : -e.amount), 0);
    expect(net).toBe(0); // deposit refunded on cancel, or at least reversed
  });

  it('BUG-DEPOSIT-4: a GCash payment whose reference the cashier typed as "Deposit" vanishes from cash flow and the X-reading', async () => {
    const owner = (await db.staff.where('role').equals('owner').first())!;
    const shift = await A.openShift(owner.id, 0);
    const p = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price }], payments: [{ method: 'gcash', amount: p.price, ref: 'Deposit' }], discount: 0, shiftId: shift.id });
    const inflow = salesInflows([sale]).reduce((s, i) => s + i.amount, 0);
    const r = reading(shift, [sale]);
    expect({ inflow, gcashInReading: r.byMethod.gcash }).toEqual({ inflow: p.price, gcashInReading: p.price });
  });
});
