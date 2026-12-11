// Reports totals, input validation on money, item code uniqueness.
import { db } from '@/data/db';
import * as A from '@/data/actions';
import { createProduct, updateProduct, findProductByCode } from '@/data/inventoryActions';
import { importProducts } from '@/data/settingsActions';
import { summariseSales, topProducts } from '@/screens/reports/calc';
import { findByCode } from '@/screens/pos/helpers';
import { avgDailyIn } from '@/domain/cashflow';
import { freshDb, bySku, supplier } from './_fx';

beforeEach(async () => {
  await freshDb();
});

const pmap = async () => new Map((await db.products.toArray()).map((p) => [p.id, p]));

describe('reports', () => {
  it('BUG-REP-1: receiving a PO at a new buy price rewrites the cost (and margin) of sales made last week', async () => {
    const chain = await bySku('CH-KMC-11'); // cost 520.00, price 850.00
    const sale = await A.recordSale({ lines: [{ productId: chain.id, qty: 1, unitPrice: chain.price }], payments: [{ method: 'cash', amount: chain.price, ref: '' }], discount: 0 });
    const before = summariseSales([sale], await pmap()).cost;
    const s = await supplier('net30');
    const po = await A.createPO(s.id, [{ productId: chain.id, qty: 5, unitCost: 70_000 }], 1); // price went up to 700.00
    await A.setPOStatus(po.id, 'sent');
    await A.receivePO(po.id, [{ productId: chain.id, qty: 5 }]);
    const after = summariseSales([sale], await pmap()).cost;
    expect({ before, after }).toEqual({ before: 52_000, after: 52_000 });
  });

  it('BUG-REP-2: a bundle sale is costed at the bundle row cost (often 0), not its parts', async () => {
    const pads = await bySku('BP-RES'); // cost 180
    const cable = await bySku('BC-CABLE'); // cost 120
    const kit = await createProduct({ sku: 'KIT-BRK', barcode: '', name: 'Brake kit', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 60_000, isSerialized: false, isBundle: true, bundleItems: [{ productId: pads.id, qty: 1 }, { productId: cable.id, qty: 1 }], images: [] });
    const sale = await A.recordSale({ lines: [{ productId: kit.id, qty: 1, unitPrice: kit.price }], payments: [{ method: 'cash', amount: kit.price, ref: '' }], discount: 0 });
    const sum = summariseSales([sale], await pmap());
    const top = topProducts([sale], await pmap())[0];
    expect({ cost: sum.cost, margin: sum.margin, topMargin: top.margin }).toEqual({ cost: 30_000, margin: 30_000, topMargin: 30_000 });
  });

  it('BUG-REP-3: discount above the subtotal is stored raw, so the report shows a bigger discount than gross minus net', async () => {
    const tube = await bySku('TB-275-AV'); // 180.00
    const sale = await A.recordSale({ lines: [{ productId: tube.id, qty: 1, unitPrice: tube.price }], payments: [], discount: 50_000 });
    const s = summariseSales([sale], await pmap());
    expect(s.gross - s.discounts).toBe(s.net);
  });

  it('INFO-REP-4: summariseSales by method adds up to net for normal mixed payments with change (expected to pass)', async () => {
    const helmet = await bySku('HM-MTB'); // 1,950.00
    const sale = await A.recordSale({ lines: [{ productId: helmet.id, qty: 1, unitPrice: helmet.price }], payments: [{ method: 'gcash', amount: 100_000, ref: 'g' }, { method: 'cash', amount: 50_000, ref: '' }, { method: 'cash', amount: 100_000, ref: '' }], discount: 0 });
    const s = summariseSales([sale], await pmap());
    expect(Object.values(s.byMethod).reduce((a, b) => a + b, 0)).toBe(s.net);
    expect(sale.change).toBe(55_000);
  });
});

describe('money input validation in actions', () => {
  it('BUG-VAL-1: recordSale accepts a negative discount (charges more than the shelf price)', async () => {
    const tube = await bySku('TB-275-AV');
    let accepted = true;
    try {
      await A.recordSale({ lines: [{ productId: tube.id, qty: 1, unitPrice: tube.price }], payments: [{ method: 'cash', amount: tube.price + 10_000, ref: '' }], discount: -10_000 });
    } catch {
      accepted = false;
    }
    expect(accepted).toBe(false);
  });

  it('BUG-VAL-2: recordSale accepts a negative payment line, which then drops out of cash flow', async () => {
    const tube = await bySku('TB-275-AV'); // 180.00
    let accepted = true;
    try {
      await A.recordSale({ lines: [{ productId: tube.id, qty: 1, unitPrice: tube.price }], payments: [{ method: 'cash', amount: 50_000, ref: '' }, { method: 'card', amount: -32_000, ref: 'x' }], discount: 0 });
    } catch {
      accepted = false;
    }
    expect(accepted).toBe(false);
  });

  it('BUG-VAL-3: recordSale accepts a negative or fractional unit price', async () => {
    const tube = await bySku('TB-275-AV');
    const bad: number[] = [];
    for (const unitPrice of [-100, 12.5]) {
      try {
        await A.recordSale({ lines: [{ productId: tube.id, qty: 1, unitPrice }], payments: [{ method: 'cash', amount: 100, ref: '' }], discount: 0 });
        bad.push(unitPrice);
      } catch {
        /* refused */
      }
    }
    expect(bad).toEqual([]);
  });

  it('BUG-VAL-4: payBill and payMechanic accept fractional centavos', async () => {
    let accepted = true;
    try {
      await A.payMechanic((await db.staff.where('role').equals('mechanic').first())!.id, 0.5, 'cash');
    } catch {
      accepted = false;
    }
    expect(accepted).toBe(false);
  });

  it('INFO-VAL-5: avgDailyIn treats a single big sale made an hour ago as the daily rate for the whole forecast', () => {
    const now = new Date('2026-12-01T15:00:00').getTime();
    const sale = { id: 's', voided: false, change: 0, createdAt: new Date(now - 3_600_000).toISOString(), payments: [{ method: 'cash', amount: 2_000_000, ref: '' }] } as any;
    expect(avgDailyIn([sale], 30, now)).toBe(2_000_000); // documents the behaviour: P20,000 a day assumed from one bike sale
  });
});

describe('item codes', () => {
  it('BUG-CODE-1: CSV import does not check barcodes, so two products share one barcode', async () => {
    const chain = await bySku('CH-KMC-11');
    await importProducts([{ sku: 'NEW-1', barcode: chain.barcode, name: 'Other', category: 'Drivetrain', brand: '', cost: 100, price: 200, storeQty: 1, warehouseQty: 0, storeReorder: 0, warehouseReorder: 0, serialized: false } as any]);
    const dupes = (await db.products.toArray()).filter((p) => p.barcode === chain.barcode).length;
    expect(dupes).toBe(1);
  });

  it('BUG-CODE-2: one product\'s item code can equal another product\'s barcode; POS scan then picks by list order, inventory scan picks the barcode', async () => {
    const chain = await bySku('CH-KMC-11');
    let accepted = true;
    try {
      await createProduct({ sku: chain.barcode, barcode: '', name: 'Clash', category: 'Drivetrain', brand: '', unit: 'pc', cost: 0, price: 100, isSerialized: false, isBundle: false, bundleItems: [], images: [] });
    } catch {
      accepted = false;
    }
    const all = await db.products.toArray();
    const clashFirst = [...all].sort((a) => (a.name === 'Clash' ? -1 : 1));
    const pos = findByCode(clashFirst, chain.barcode)?.name;
    const inv = (await findProductByCode(chain.barcode))?.name;
    expect({ accepted, sameProductBothScanners: pos === inv }).toEqual({ accepted: false, sameProductBothScanners: true });
  });

  it('OK-CODE-3: createProduct and updateProduct refuse a duplicate item code regardless of case and spaces (expected to pass)', async () => {
    const chain = await bySku('CH-KMC-11');
    await expect(createProduct({ sku: ' ch-kmc-11 ', barcode: '', name: 'X', category: 'Drivetrain', brand: '', unit: 'pc', cost: 0, price: 1, isSerialized: false, isBundle: false, bundleItems: [], images: [] })).rejects.toThrow(/already used/);
    const tube = await bySku('TB-275-AV');
    await expect(updateProduct(tube.id, { ...tube, sku: chain.sku.toLowerCase() })).rejects.toThrow();
  });

  it('BUG-CODE-4: two devices that share a catalogue both mint the same next item code offline', async () => {
    const { setDevicePrefix } = await import('@/domain/util');
    const mk = async (device: string) => {
      setDevicePrefix(device);
      await freshDb();
      const p = await createProduct({ sku: '', barcode: '', name: 'Pump', category: 'Accessories', brand: '', unit: 'pc', cost: 0, price: 100, isSerialized: false, isBundle: false, bundleItems: [], images: [] });
      return { sku: p.sku };
    };
    const a = await mk('PC1');
    const b = await mk('PC2');
    setDevicePrefix('');
    expect(a.sku).toBe('ACC-PC1-0001');
    expect(a.sku).not.toBe(b.sku); // with a device code each device numbers in its own lane
  });
});
