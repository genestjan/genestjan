// Stock ledger invariants, bundles, serials, concurrency.
import { db } from '@/data/db';
import * as A from '@/data/actions';
import { createProduct, updateProduct } from '@/data/inventoryActions';
import { storeAvailable } from '@/screens/pos/helpers';
import { laborShare } from '@/domain/labor';
import { freshDb, bySku, lvl, readyJob, mechanic, customer, nextStart } from './_fx';

beforeEach(async () => {
  await freshDb();
});

/** Replay every movement from zero and compare with each stock row. */
async function ledgerMismatches() {
  const sum = new Map<string, number>();
  for (const m of await db.movements.toArray()) {
    if (m.from) sum.set(`${m.productId}:${m.from}`, (sum.get(`${m.productId}:${m.from}`) ?? 0) - m.qty);
    if (m.to) sum.set(`${m.productId}:${m.to}`, (sum.get(`${m.productId}:${m.to}`) ?? 0) + m.qty);
  }
  return sum;
}

describe('serial numbers', () => {
  it('BUG-SERIAL-1: two serialised bikes sold on one line with a single frame number', async () => {
    const bike = await bySku('BK-MTB-275'); // 2 in store
    let accepted = true;
    try {
      await A.recordSale({ lines: [{ productId: bike.id, qty: 2, unitPrice: bike.price, serial: 'TX-001' }], payments: [{ method: 'cash', amount: bike.price * 2, ref: '' }], discount: 0 });
    } catch {
      accepted = false;
    }
    expect(accepted).toBe(false);
  });

  it('BUG-SERIAL-2: the same frame number can be sold twice', async () => {
    const bike = await bySku('BK-MTB-275');
    const sell = () => A.recordSale({ lines: [{ productId: bike.id, qty: 1, unitPrice: bike.price, serial: 'TX-001' }], payments: [{ method: 'cash', amount: bike.price, ref: '' }], discount: 0 });
    await sell();
    await expect(sell()).rejects.toThrow();
  });

  it('BUG-SERIAL-3: a serialised frame inside a bundle is sold with no frame number', async () => {
    const frame = await bySku('FRM-MTB-29');
    const gs = await bySku('GS-DEO-1X11');
    const input = { sku: 'BLD-1', barcode: '', name: 'Build kit', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 2_000_000, isSerialized: false, isBundle: true, bundleItems: [{ productId: frame.id, qty: 1 }, { productId: gs.id, qty: 1 }], images: [] };
    // Fix 14: a serialised part cannot be put in a bundle at all.
    await expect(createProduct(input)).rejects.toThrow(/serial/i);
    // Older data may still hold such a bundle: selling it is refused too.
    const build = { ...input, id: 'legacy-bld', active: true, createdAt: new Date().toISOString() };
    await db.products.add(build as any);
    let accepted = true;
    try {
      await A.recordSale({ lines: [{ productId: build.id, qty: 1, unitPrice: build.price }], payments: [{ method: 'cash', amount: build.price, ref: '' }], discount: 0 });
    } catch {
      accepted = false;
    }
    expect(accepted).toBe(false);
  });
});

describe('ledger invariants', () => {
  it('BUG-STOCK-1: count below reserved, then billing the job drives on-hand negative through a repair (not a count)', async () => {
    const grease = await bySku('GR-GREASE'); // store 4
    // Reserve 4 for a job
    const wo = await readyJob({ laborFee: 50_000, parts: [{ sku: 'GR-GREASE', qty: 4 }] });
    expect((await lvl(grease.id, 'STORE')).reserved).toBe(4);
    // Physical count finds only 3 tins
    await A.adjustCount(grease.id, 'STORE', 3);
    let billed = true;
    try {
      await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 50_000 + grease.price * 4, ref: '' }]);
    } catch {
      billed = false;
    }
    const after = await lvl(grease.id, 'STORE');
    expect({ billed, quantity: after.quantity, reserved: after.reserved }).toEqual({ billed: false, quantity: 3, reserved: 0 }); // the job line lost its part (flagged short), so nothing stays held
  });

  it('BUG-STOCK-2: addJobPart on a cancelled job reserves stock that is never released (action level; UI disables it)', async () => {
    const tube = await bySku('TB-275-AV');
    const cust = await customer();
    const mech = await mechanic();
    const est = await A.saveEstimate({ customerId: cust.id, bikeId: null, status: 'draft', complaint: '', lines: [] });
    const wo = await A.approveEstimateToJob(est.id, { mechanicId: mech.id, bay: 'Bay 3', start: nextStart() });
    await A.setJobStatus(wo.id, 'cancelled');
    let threw = false;
    try {
      await A.addJobPart(wo.id, tube.id, 3);
    } catch {
      threw = true;
    }
    expect({ threw, reserved: (await lvl(tube.id, 'STORE')).reserved }).toEqual({ threw: true, reserved: 0 });
  });

  it('BUG-STOCK-3: updateLevelSettings read-modify-write outside a transaction undoes a concurrent sale (stock changes with no movement)', async () => {
    const chain = await bySku('CH-KMC-11'); // store 6
    const table = db.stock;
    const realGet = table.get.bind(table);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let saleDone!: Promise<unknown>;
    const spy = vi.spyOn(table, 'get').mockImplementationOnce((async (key: any) => {
      const row = await realGet(key); // reads quantity 6
      saleDone = A.recordSale({ lines: [{ productId: chain.id, qty: 2, unitPrice: chain.price }], payments: [{ method: 'cash', amount: chain.price * 2, ref: '' }], discount: 0 });
      await saleDone; // the sale commits quantity 4 in the gap
      release();
      return row;
    }) as any);
    await A.updateLevelSettings(chain.id, 'STORE', { reorderPoint: 5 });
    await gate;
    spy.mockRestore();
    const q = (await lvl(chain.id, 'STORE')).quantity;
    const moved = (await db.movements.where('productId').equals(chain.id).toArray()).reduce((s, m) => s + (m.to === 'STORE' ? m.qty : 0) - (m.from === 'STORE' ? m.qty : 0), 0);
    expect({ quantity: q, sixPlusMovements: 6 + moved }).toEqual({ quantity: 4, sixPlusMovements: 4 });
  });

  it('BUG-BUNDLE-1: an indirect bundle cycle (A contains B, B contains A) is accepted, then the bundle can never be sold', async () => {
    const pads = await bySku('BP-RES');
    const a = await createProduct({ sku: 'CYC-A', barcode: '', name: 'A', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 100, isSerialized: false, isBundle: true, bundleItems: [{ productId: pads.id, qty: 1 }], images: [] });
    const b = await createProduct({ sku: 'CYC-B', barcode: '', name: 'B', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 100, isSerialized: false, isBundle: true, bundleItems: [{ productId: a.id, qty: 1 }], images: [] });
    let saved = true;
    try {
      await updateProduct(a.id, { ...a, bundleItems: [{ productId: b.id, qty: 1 }] });
    } catch {
      saved = false;
    }
    expect(saved).toBe(false);
  });

  it('BUG-BUNDLE-2: POS shows 0 available for a bundle that contains a bundle, though recordSale can sell it', async () => {
    const pads = await bySku('BP-RES');
    const kit = await bySku('KIT-TUNE');
    const big = await createProduct({ sku: 'BIG-KIT', barcode: '', name: 'Big kit', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 200_000, isSerialized: false, isBundle: true, bundleItems: [{ productId: kit.id, qty: 1 }, { productId: pads.id, qty: 1 }], images: [] });
    const products = new Map((await db.products.toArray()).map((p) => [p.id, p]));
    const levels = new Map((await db.stock.toArray()).map((l) => [l.id, l]));
    const shown = storeAvailable(big, products, levels);
    await A.recordSale({ lines: [{ productId: big.id, qty: 1, unitPrice: big.price }], payments: [{ method: 'cash', amount: big.price, ref: '' }], discount: 0 });
    expect(shown).toBeGreaterThan(0);
  });

  it('OK-LEDGER: after a mixed day (opening, sale, kit, transfer, count, PO, repair) every stock row equals opening + movements', async () => {
    // Seed stock has no opening movements, so measure the change from a snapshot.
    const snap = new Map((await db.stock.toArray()).map((l) => [l.id, l.quantity]));
    const chain = await bySku('CH-KMC-11');
    const kit = await bySku('KIT-TUNE');
    await A.recordSale({ lines: [{ productId: chain.id, qty: 1, unitPrice: chain.price }, { productId: kit.id, qty: 2, unitPrice: kit.price }], payments: [{ method: 'cash', amount: 10_000_000, ref: '' }], discount: 0 });
    await A.transferStock(chain.id, 'WAREHOUSE', 'STORE', 5);
    await A.adjustCount(chain.id, 'STORE', 7);
    const wo = await readyJob({ laborFee: 10_000, parts: [{ sku: 'BP-RES', qty: 2 }] });
    const pads = await bySku('BP-RES');
    await A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 10_000 + 2 * pads.price, ref: '' }]);
    const sum = await ledgerMismatches();
    const bad = (await db.stock.toArray()).filter((l) => l.quantity !== (snap.get(l.id) ?? 0) + (sum.get(l.id) ?? 0));
    expect(bad).toEqual([]);
    expect((await db.stock.toArray()).filter((l) => l.reserved < 0 || l.quantity - l.reserved < 0)).toEqual([]);
  });
});

describe('concurrency (expected to pass)', () => {
  it('OK-CONC-1: two sales racing for the last unit: exactly one wins', async () => {
    const bike = await bySku('BK-RB-700'); // 1 in store
    const sell = (s: string) => A.recordSale({ lines: [{ productId: bike.id, qty: 1, unitPrice: bike.price, serial: s }], payments: [{ method: 'cash', amount: bike.price, ref: '' }], discount: 0 });
    const r = await Promise.allSettled([sell('a'), sell('b')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await lvl(bike.id, 'STORE')).quantity).toBe(0);
  });

  it('OK-CONC-2: billing the same job twice at once: one sale only', async () => {
    const wo = await readyJob({ laborFee: 50_000 });
    const r = await Promise.allSettled([A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 50_000, ref: '' }]), A.completeRepairBilling(wo.id, [{ method: 'cash', amount: 50_000, ref: '' }])]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await db.sales.where('workOrderId').equals(wo.id).count()).toBe(1);
  });

  it('OK-CONC-3: 10 parallel sales get 10 distinct receipt numbers', async () => {
    const tube = await bySku('TB-275-AV');
    const all = await Promise.all(Array.from({ length: 10 }, () => A.recordSale({ lines: [{ productId: tube.id, qty: 1, unitPrice: tube.price }], payments: [{ method: 'cash', amount: tube.price, ref: '' }], discount: 0 })));
    expect(new Set(all.map((s) => s.receiptNo)).size).toBe(10);
  });
});

describe('labour split (expected to pass)', () => {
  it('OK-LABOR: mechanic + shop == net, both whole and >= 0, for 20,000 random bills', () => {
    let seed = 42;
    const rnd = (m: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % m);
    for (let i = 0; i < 20_000; i++) {
      const lines = Array.from({ length: 1 + rnd(5) }, (_, k) => ({ kind: (k === 0 || rnd(2) ? 'labor' : 'part') as 'labor' | 'part', qty: 1 + rnd(3), unitPrice: rnd(500_000) + 1 }));
      const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
      const discount = rnd(total + 10_000);
      const pct = [0, 33, 65, 100, 101, -5][rnd(6)];
      const r = laborShare(lines, discount, 'm', pct)!;
      expect(r.mechanic + r.shop).toBe(r.net);
      expect(r.mechanic).toBeGreaterThanOrEqual(0);
      expect(r.shop).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(r.mechanic) && Number.isInteger(r.shop)).toBe(true);
    }
  });
});
