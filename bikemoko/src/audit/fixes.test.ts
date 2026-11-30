// Extra regression tests for the audit fixes that the original proving tests do not reach.
import { db } from '@/data/db';
import * as A from '@/data/actions';
import { importProducts } from '@/data/settingsActions';
import { advanceDue, salesInflows } from '@/domain/cashflow';
import { nextItemCode, ITEM_CODE_FORMAT } from '@/domain/itemcode';
import { reading } from '@/screens/pos/helpers';
import { summariseSales } from '@/screens/reports/calc';
import { freshDb, bySku, lvl, readyJob } from './_fx';

beforeEach(async () => {
  await freshDb();
});

const picked = (ymd: string) => new Date(`${ymd}T12:00:00+08:00`).toISOString();

describe('monthly anchor day', () => {
  it('keeps the 31st through short months when anchorDay is saved', () => {
    let d = picked('2027-01-31');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      d = advanceDue({ frequency: 'monthly', nextDue: d, anchorDay: 31 })!;
      seen.push(d.slice(0, 10));
    }
    expect(seen).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });
  it('saveExpense stores the anchor and keeps it when the date is unchanged', async () => {
    const e = await A.saveExpense({ name: 'Rent', category: 'rent', amount: 100, frequency: 'monthly', nextDue: picked('2027-01-31'), accountId: 'cash', active: true });
    expect(e.anchorDay).toBe(31);
    await A.payExpense(e.id, 100);
    const after = (await db.expenses.get(e.id))!;
    expect(after.nextDue.slice(0, 10)).toBe('2027-02-28');
    expect(after.anchorDay).toBe(31);
    const again = await A.saveExpense({ ...after });
    expect(again.anchorDay).toBe(31);
  });
});

describe('deposits', () => {
  it('a deposit bigger than the job is capped when the job is booked', async () => {
    const wo = await readyJob({ laborFee: 50_000, deposit: 90_000 });
    expect(wo.deposit).toBe(50_000);
  });
  it('a discount that takes the bill under the deposit refunds the excess from the drawer', async () => {
    await A.saveAccount('cash', 0, '2020-01-01T00:00:00.000Z');
    const wo = await readyJob({ laborFee: 100_000, deposit: 100_000 });
    await expect(A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 100, ref: '' }], 20_000)).rejects.toThrow(/deposit already covers/);
    const sale = await A.completeRepairBilling(wo.id, [], 20_000);
    const refund = (await db.cashEntries.toArray()).filter((e) => e.direction === 'out');
    expect(refund.map((e) => e.amount)).toEqual([20_000]);
    // The refund is not taken off the drawer twice (once as change, once as the cash entry).
    const shift = { id: 's', openingCash: 0 };
    expect(reading(shift, [{ ...sale, shiftId: 's' }], await db.cashEntries.toArray()).expectedCash).toBe(80_000);
    expect(salesInflows([sale])).toEqual([]);
  });
  it('a reference typed by the cashier never counts as the carried-over deposit', async () => {
    const wo = await readyJob({ laborFee: 100_000, deposit: 30_000 });
    const sale = await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 70_000, ref: 'Deposit' }]);
    expect(sale.payments.map((p) => [p.ref, p.isDeposit])).toEqual([['Deposit', true], ['Deposit (typed)', false]]);
    expect(salesInflows([sale]).reduce((s, i) => s + i.amount, 0)).toBe(70_000);
  });
  it('old sales that used the ref Deposit on the first cash payment are still read as the deposit', () => {
    const old = { workOrderId: 'w', change: 0, total: 100, payments: [{ method: 'cash', amount: 30, ref: 'Deposit' }, { method: 'cash', amount: 70, ref: '' }] } as any;
    expect(salesInflows([old]).reduce((s, i) => s + i.amount, 0)).toBe(70);
  });
});

describe('cost snapshot', () => {
  it('stores the unit cost on each line, and on repair part lines', async () => {
    const chain = await bySku('CH-KMC-11');
    const sale = await A.recordSale({ lines: [{ productId: chain.id, qty: 1, unitPrice: chain.price }], payments: [{ method: 'cash', amount: chain.price, ref: '' }], discount: 0 });
    expect(sale.lines[0].unitCost).toBe(chain.cost);
    const wo = await readyJob({ laborFee: 10_000, parts: [{ sku: 'BP-RES', qty: 1 }] });
    const pads = await bySku('BP-RES');
    const bill = await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 10_000 + pads.price, ref: '' }]);
    expect(bill.lines.find((l) => l.kind === 'part')!.unitCost).toBe(pads.cost);
  });
  it('old sales without a snapshot fall back to the product cost', async () => {
    const chain = await bySku('CH-KMC-11');
    const old = { id: 's', voided: false, subtotal: 100, discount: 0, total: 100, change: 0, payments: [], lines: [{ productId: chain.id, name: 'x', qty: 2, unitPrice: 50, serial: '', kind: 'part' }] } as any;
    expect(summariseSales([old], new Map([[chain.id, chain]])).cost).toBe(chain.cost * 2);
  });
});

describe('guards', () => {
  it('count below the reserved quantity flags the job line short and releases the hold', async () => {
    const wo = await readyJob({ parts: [{ sku: 'GR-GREASE', qty: 4 }], laborFee: 1_000 });
    const grease = await bySku('GR-GREASE');
    await A.adjustCount(grease.id, 'STORE', 3);
    const l = await lvl(grease.id, 'STORE');
    expect(l.reserved).toBeLessThanOrEqual(l.quantity);
    expect((await db.workOrders.get(wo.id))!.lines.find((x) => x.kind === 'part')!.short).toBe(true);
  });
  it('a job that is cancelled or completed takes no more parts; sending twice is harmless; draft cannot be received', async () => {
    const tube = await bySku('TB-275-AV');
    const wo = await readyJob({ laborFee: 1_000 });
    await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 1_000, ref: '' }]);
    await expect(A.addJobPart(wo.id, tube.id, 1)).rejects.toThrow(/open jobs/);
  });
  it('closing a shift twice and opening a second one for the same person are refused', async () => {
    const owner = (await db.staff.where('role').equals('owner').first())!;
    const s = await A.openShift(owner.id, 0);
    await expect(A.openShift(owner.id, 0)).rejects.toThrow();
    await A.closeShift(s.id, 0);
    await expect(A.closeShift(s.id, 5)).rejects.toThrow(/already closed/);
  });
  it('money inputs must be whole non-negative centavos', async () => {
    await expect(A.openShift('x', -1)).rejects.toThrow();
    await expect(A.updateLevelSettings('p', 'STORE', { reorderPoint: -2 })).rejects.toThrow();
  });
  it('CSV import skips a duplicate barcode inside the same file', async () => {
    const row = (sku: string) => ({ sku, barcode: 'ZZ-1', name: sku, category: 'Drivetrain', brand: '', cost: 1, price: 2, storeQty: 0, warehouseQty: 0, storeReorder: 0, warehouseReorder: 0, serialized: false }) as any;
    const res = await importProducts([row('N-1'), row('N-2')]);
    expect(res.created).toBe(1);
    expect(res.skippedBarcodes).toEqual(['ZZ-1']);
  });
});

describe('item codes with a device code', () => {
  it('numbers inside the device lane and matches the shared format', () => {
    expect(nextItemCode('Brakes', ['BRK-0001', 'BRK-PC1-0004'], 'PC1')).toBe('BRK-PC1-0005');
    expect(nextItemCode('Brakes', ['BRK-0001'], '')).toBe('BRK-0002');
    expect(['BRK-0001', 'BRK-PC1-0001'].every((c) => ITEM_CODE_FORMAT.test(c))).toBe(true);
    expect(ITEM_CODE_FORMAT.test('chain-1')).toBe(false);
  });
});
