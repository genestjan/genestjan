import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useTestDb, db } from './db';
import { seedIfEmpty } from './seed';
import { recordSale } from './actions';
import {
  assignItemCodes, countUnsynced, exportBackup, importProducts, resetDemoData, restoreBackup, saveService, saveSettings, saveStaff, validateBackup,
} from './settingsActions';
import { levelId } from '@/domain/stock';
import type { ImportRow } from '@/screens/settings/csv';

let n = 0;
beforeEach(async () => {
  useTestDb('s' + n++);
  await seedIfEmpty();
});

const row = (o: Partial<ImportRow> = {}): ImportRow => ({
  sku: 'NEW-1', barcode: '999', name: 'New item', category: 'Misc', brand: 'X', cost: 10000, price: 15000,
  storeQty: 4, warehouseQty: 9, storeReorder: 2, warehouseReorder: 5, serialized: false, ...o,
});

describe('importProducts', () => {
  it('creates products, both stock levels and opening movements in one go', async () => {
    const before = await db.products.count();
    const res = await importProducts([row(), row({ sku: 'NEW-2', barcode: '998', storeQty: 0, warehouseQty: 0 })], 'staff-1');
    expect(res).toMatchObject({ created: 2, skippedSkus: [], skippedBarcodes: [] });
    expect(await db.products.count()).toBe(before + 2);
    const p = (await db.products.where('sku').equals('NEW-1').first())!;
    expect(p.price).toBe(15000);
    expect((await db.stock.get(levelId(p.id, 'STORE')))).toMatchObject({ quantity: 4, reorderPoint: 2 });
    expect((await db.stock.get(levelId(p.id, 'WAREHOUSE')))).toMatchObject({ quantity: 9, reorderPoint: 5 });
    const moves = await db.movements.where('productId').equals(p.id).toArray();
    expect(moves.map((m) => [m.reason, m.to, m.qty]).sort()).toEqual([['opening', 'STORE', 4], ['opening', 'WAREHOUSE', 9]]);
    expect(moves.every((m) => m.staffId === 'staff-1')).toBe(true);
    // zero-quantity product still gets levels (so reorder points exist) but no movement
    const p2 = (await db.products.where('sku').equals('NEW-2').first())!;
    expect(await db.stock.get(levelId(p2.id, 'STORE'))).toBeDefined();
    expect(await db.movements.where('productId').equals(p2.id).count()).toBe(0);
    expect(await countUnsynced()).toBe(1);
  });

  it('skips SKUs that already exist, case-insensitively, and never overwrites', async () => {
    const existing = (await db.products.toArray())[0];
    const res = await importProducts([row({ sku: existing.sku.toLowerCase(), price: 1, barcode: '997' }), row()]);
    expect(res.created).toBe(1);
    expect(res.skippedSkus).toHaveLength(1);
    expect((await db.products.get(existing.id))!.price).toBe(existing.price);
  });

  it('adds nothing and no outbox row for an empty import', async () => {
    const out = await db.outbox.count();
    expect(await importProducts([])).toMatchObject({ created: 0, skippedSkus: [], skippedBarcodes: [] });
    expect(await db.outbox.count()).toBe(out);
  });
});

describe('item codes in import', () => {
  it('generates codes for blank rows, unique within the file and against the catalogue', async () => {
    const res = await importProducts([
      row({ sku: '', name: 'Pads A', category: 'Brakes', barcode: 'b1' }),
      row({ sku: '', name: 'Pads B', category: 'Brakes', barcode: 'b2' }),
      row({ sku: 'BRK-9001', name: 'Given', category: 'Brakes', barcode: 'b3' }),
      row({ sku: '', name: 'Pads C', category: 'Brakes', barcode: 'b4' }),
    ]);
    expect(res.created).toBe(4);
    expect(res.generated).toBe(3);
    const skus = (await db.products.toArray()).map((p) => p.sku.toLowerCase());
    expect(new Set(skus).size).toBe(skus.length);
    const gen = (await db.products.filter((p) => p.name.startsWith('Pads')).toArray()).map((p) => p.sku);
    expect(gen).toHaveLength(3);
    expect(gen.every((c) => /^BRK-\d{4}$/.test(c))).toBe(true);
    expect(gen).not.toContain('BRK-9001');
  });
});

describe('assignItemCodes', () => {
  it('codes products without movements and lists the ones it cannot touch', async () => {
    const [a] = (await db.products.toArray());
    await db.products.clear();
    await db.movements.clear();
    await db.products.add(a);
    await db.movements.add({ id: 'm1', productId: a.id, from: null, to: 'STORE', qty: 1, reason: 'opening', createdAt: new Date().toISOString() } as never);
    await db.products.update(a.id, { sku: 'old-code' });
    await db.products.add({ ...a, id: 'free1', sku: '', barcode: 'x1', name: 'No code', category: 'Lights' });
    await db.products.add({ ...a, id: 'free2', sku: 'weird', barcode: 'x2', name: 'Odd code', category: 'Lights' });
    const res = await assignItemCodes();
    expect(res.assigned).toBe(2);
    expect(res.locked.some((l) => l.id === a.id && l.sku === 'old-code')).toBe(true);
    expect((await db.products.get('free1'))!.sku).toMatch(/^LGT-\d{4}$/);
    expect((await db.products.get('free2'))!.sku).toMatch(/^LGT-\d{4}$/);
    expect((await db.products.get('free1'))!.sku).not.toBe((await db.products.get('free2'))!.sku);
    expect((await db.products.get(a.id))!.sku).toBe('old-code');
    expect((await assignItemCodes()).assigned).toBe(0);
  });
});

describe('saveSettings, staff, services', () => {
  it('validates and saves shop settings', async () => {
    const cur = (await db.settings.get('shop'))!;
    const { id: _id, ...rest } = cur;
    await expect(saveSettings({ ...rest, closeHour: rest.openHour })).rejects.toThrow(/Closing/);
    await expect(saveSettings({ ...rest, warrantyDays: 0 })).rejects.toThrow(/Day counts/);
    await saveSettings({ ...rest, shopName: ' Bikemoko GenSan ', warrantyDays: 45 });
    expect(await db.settings.get('shop')).toMatchObject({ shopName: 'Bikemoko GenSan', warrantyDays: 45 });
  });

  it('enforces PIN format, unique active PINs and at least one owner', async () => {
    const staff = await db.staff.toArray();
    const owner = staff.find((s) => s.role === 'owner')!;
    const cashier = staff.find((s) => s.role === 'cashier')!;
    await expect(saveStaff({ ...cashier, pin: '12' })).rejects.toThrow(/4 digits/);
    await expect(saveStaff({ ...cashier, pin: owner.pin })).rejects.toThrow(/already uses/);
    await expect(saveStaff({ ...owner, active: false })).rejects.toThrow(/at least one active owner/);
    await expect(saveStaff({ ...owner, role: 'cashier' })).rejects.toThrow(/at least one active owner/);
    await saveStaff({ ...cashier, pin: '9021', skills: [' till ', ''] });
    expect(await db.staff.get(cashier.id)).toMatchObject({ pin: '9021', skills: ['till'] });
    const added = await saveStaff({ name: 'New Mech', role: 'mechanic', pin: '5566', skills: [], dailyCapacityMins: 480, laborSharePct: 65, color: '#22c55e', active: true });
    expect(await db.staff.get(added.id)).toBeDefined();
  });

  it('saves a service with a clean checklist', async () => {
    const s = await saveService({ name: 'Chain Clean', category: '', laborFee: 20000, durationMins: 20, checklist: ['Degrease', '  ', 'Lube'], active: true });
    expect(await db.services.get(s.id)).toMatchObject({ category: 'General', checklist: ['Degrease', 'Lube'] });
    await expect(saveService({ ...s, name: ' ' })).rejects.toThrow();
  });
});

describe('backup, restore, reset', () => {
  it('round-trips everything through a backup', async () => {
    const p = (await db.products.toArray())[0];
    await recordSale({ lines: [{ productId: p.id, qty: 1, unitPrice: p.price, serial: p.isSerialized ? 'SER1' : '' }], payments: [{ method: 'cash', amount: p.price, ref: '' }], discount: 0 });
    await db.products.update(p.id, { images: ['data:image/jpeg;base64,AAAA'] });
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    expect(validateBackup(backup)).toBeNull();
    const sales = await db.sales.count();
    const products = await db.products.count();

    await db.sales.clear();
    await db.products.clear();
    await db.customers.add({ id: 'extra', name: 'Extra', phone: '', messenger: '', channel: 'sms', notes: '', createdAt: '' });
    await restoreBackup(backup);
    expect(await db.sales.count()).toBe(sales);
    expect(await db.products.count()).toBe(products);
    expect(await db.customers.get('extra')).toBeUndefined();
    expect((await db.products.get(p.id))!.images).toEqual(['data:image/jpeg;base64,AAAA']);
  });

  it('restores an old backup without product images as empty photo lists', async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    for (const p of backup.tables.products) delete p.images;
    await restoreBackup(backup);
    expect((await db.products.toArray()).every((p) => Array.isArray(p.images) && p.images.length === 0)).toBe(true);
  });

  const bill = { id: 'b1', supplierId: 's1', poId: null, amount: 5000, paid: 0, dueDate: '2026-04-01T00:00:00.000Z', status: 'open' as const, notes: 'PO-1', createdAt: '2026-03-01T00:00:00.000Z' };
  const entry = { id: 'ce1', date: '2026-03-02T00:00:00.000Z', direction: 'out' as const, accountId: 'bank' as const, amount: 1000, category: 'supplier' as const, refType: 'bill' as const, refId: 'b1', note: '', staffId: null };
  const account = { id: 'cash' as const, name: 'Cash drawer', openingBalance: 25000, openingDate: '2026-03-01T00:00:00.000Z' };
  const expense = { id: 'ex1', name: 'Rent', category: 'rent' as const, amount: 9000, frequency: 'monthly' as const, nextDue: '2026-04-01T00:00:00.000Z', accountId: 'bank' as const, active: true };

  it('backs up and restores bills, cash entries, accounts and expenses', async () => {
    await db.bills.add(bill);
    await db.cashEntries.add(entry);
    await db.accounts.add(account);
    await db.expenses.add(expense);
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    expect(backup.tables.bills).toEqual([bill]);
    expect(backup.tables.cashEntries).toEqual([entry]);
    expect(validateBackup(backup)).toBeNull();

    await db.bills.clear();
    await db.cashEntries.clear();
    await db.accounts.clear();
    await db.expenses.clear();
    await db.bills.add({ ...bill, id: 'other' });
    await restoreBackup(backup);
    expect(await db.bills.toArray()).toEqual([bill]);
    expect(await db.cashEntries.toArray()).toEqual([entry]);
    expect(await db.accounts.toArray()).toEqual([account]);
    expect(await db.expenses.toArray()).toEqual([expense]);
  });

  it('restores a backup made before the money tables existed, leaving them empty', async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    for (const t of ['accounts', 'bills', 'expenses', 'cashEntries']) delete backup.tables[t];
    expect(validateBackup(backup)).toBeNull();
    await db.bills.add(bill);
    await restoreBackup(backup);
    expect(await db.bills.count()).toBe(0);
    expect(await db.products.count()).toBeGreaterThan(5);
  });

  it('refuses a bad file and leaves data alone', async () => {
    const before = await db.products.count();
    expect(validateBackup({ hello: 1 })).toMatch(/not a Bikemoko backup/);
    await expect(restoreBackup({ format: 'bikemoko-backup', version: 1, tables: {} })).rejects.toThrow(/missing/);
    expect(await db.products.count()).toBe(before);
  });

  it('a failed restore rolls back completely', async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    backup.tables.staff = [...backup.tables.staff, backup.tables.staff[0]]; // duplicate key makes bulkAdd fail
    const before = await db.products.count();
    await expect(restoreBackup(backup)).rejects.toThrow();
    expect(await db.products.count()).toBe(before);
  });

  it('reset wipes changes and reloads the demo data', async () => {
    await importProducts([row()]);
    await resetDemoData();
    expect(await db.products.where('sku').equals('NEW-1').count()).toBe(0);
    expect(await db.products.count()).toBeGreaterThan(5);
    expect(await db.staff.count()).toBe(5);
  });
});

describe('startFresh', () => {
  it('erases sample data but keeps settings, services and owners', async () => {
    const { startFresh } = await import('./settingsActions');
    const { db } = await import('./db');
    await startFresh();
    expect(await db.products.count()).toBe(0);
    expect(await db.customers.count()).toBe(0);
    expect(await db.suppliers.count()).toBe(0);
    expect(await db.services.count()).toBeGreaterThan(0);
    expect(await db.settings.get('shop')).toBeTruthy();
    const staff = await db.staff.toArray();
    expect(staff.length).toBeGreaterThan(0);
    expect(staff.every((s) => s.role === 'owner')).toBe(true);
  });

  it('clears bills, expenses, cash entries and accounts too', async () => {
    const { startFresh } = await import('./settingsActions');
    const { db } = await import('./db');
    await db.bills.add({ id: 'b1', supplierId: 's1', poId: null, amount: 5000, paid: 0, dueDate: '2026-04-01T00:00:00.000Z', status: 'open', notes: '', createdAt: '2026-03-01T00:00:00.000Z' });
    await db.cashEntries.add({ id: 'ce1', date: '2026-03-02T00:00:00.000Z', direction: 'in', accountId: 'cash', amount: 100, category: 'other_income', refType: 'manual', refId: null, note: '', staffId: null });
    await db.accounts.add({ id: 'cash', name: 'Cash drawer', openingBalance: 100, openingDate: '2026-03-01T00:00:00.000Z' });
    await db.expenses.add({ id: 'ex1', name: 'Rent', category: 'rent', amount: 9000, frequency: 'monthly', nextDue: '2026-04-01T00:00:00.000Z', accountId: 'bank', active: true });
    await startFresh();
    expect(await db.bills.count()).toBe(0);
    expect(await db.cashEntries.count()).toBe(0);
    expect(await db.accounts.count()).toBe(0);
    expect(await db.expenses.count()).toBe(0);
  });
});
