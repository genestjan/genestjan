import { describe, it, expect, beforeEach } from 'vitest';
import { useTestDb, db } from './db';
import { seedIfEmpty } from './seed';
import { createProduct, updateProduct, findProductByCode, productHasHistory, type ProductInput } from './inventoryActions';
import { levelId } from '@/domain/stock';

let n = 0;
beforeEach(async () => {
  useTestDb('inv' + n++);
  await seedIfEmpty();
});

const base: ProductInput = {
  sku: 'NEW-1', barcode: '9990000000017', name: 'Bell', category: 'Accessories', brand: 'Ding',
  unit: 'pc', cost: 5000, price: 9000, isSerialized: false, isBundle: false, bundleItems: [], images: [],
};

describe('product photos', () => {
  const imgs = ['data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,BBBB'];
  it('creates and updates a product with photos and queues them in the outbox', async () => {
    const p = await createProduct({ ...base, images: imgs });
    expect((await db.products.get(p.id))!.images).toEqual(imgs);
    const rows = await db.outbox.toArray();
    expect(rows.find((r) => r.action === 'create_product' && (r.payload as { product: { id: string } }).product.id === p.id)).toBeTruthy();
    await updateProduct(p.id, { ...base, images: [imgs[1]] });
    expect((await db.products.get(p.id))!.images).toEqual([imgs[1]]);
    const last = (await db.outbox.toArray()).at(-1)!;
    expect(last.action).toBe('update_product');
    expect((last.payload as { images: string[] }).images).toEqual([imgs[1]]);
  });
  it('keeps at most 4 photos', async () => {
    const p = await createProduct({ ...base, images: [...imgs, ...imgs, ...imgs] });
    expect(p.images).toHaveLength(4);
  });
});

describe('createProduct', () => {
  it('creates the product, stock levels, opening movements and outbox row together', async () => {
    const outbox = await db.outbox.count();
    const p = await createProduct(base, { STORE: 5, WAREHOUSE: 12 }, null);
    expect((await db.stock.get(levelId(p.id, 'STORE')))!.quantity).toBe(5);
    expect((await db.stock.get(levelId(p.id, 'WAREHOUSE')))!.quantity).toBe(12);
    const mv = await db.movements.where('productId').equals(p.id).toArray();
    expect(mv).toHaveLength(2);
    expect(mv.every((m) => m.reason === 'opening' && m.from === null)).toBe(true);
    expect(await db.outbox.count()).toBe(outbox + 1);
  });

  it('skips zero opening quantities', async () => {
    const p = await createProduct(base, { STORE: 0, WAREHOUSE: 3 });
    expect(await db.movements.where('productId').equals(p.id).count()).toBe(1);
    expect(await db.stock.get(levelId(p.id, 'STORE'))).toBeUndefined();
  });

  it('rejects a duplicate SKU or barcode and writes nothing', async () => {
    const existing = (await db.products.toArray())[0];
    const products = await db.products.count();
    await expect(createProduct({ ...base, sku: existing.sku.toLowerCase() })).rejects.toThrow(/Item code/);
    await createProduct(base);
    await expect(createProduct({ ...base, sku: 'OTHER' })).rejects.toThrow(/Barcode/);
    expect(await db.products.count()).toBe(products + 1);
  });

  it('rejects a bad opening quantity without leaving a half-made product', async () => {
    const products = await db.products.count();
    await expect(createProduct(base, { STORE: 1.5 })).rejects.toThrow();
    expect(await db.products.count()).toBe(products);
  });

  it('bundles hold no stock and need valid parts', async () => {
    const part = (await db.products.toArray()).find((p) => !p.isSerialized && !p.isBundle)!;
    await expect(createProduct({ ...base, isBundle: true, bundleItems: [] })).rejects.toThrow(/bundle/i);
    await expect(createProduct({ ...base, isBundle: true, bundleItems: [{ productId: 'nope', qty: 1 }] })).rejects.toThrow();
    const b = await createProduct({ ...base, isBundle: true, bundleItems: [{ productId: part.id, qty: 2 }] }, { STORE: 9 });
    expect(await db.movements.where('productId').equals(b.id).count()).toBe(0);
  });
});

describe('updateProduct', () => {
  it('edits details, keeps stock, and allows keeping its own SKU', async () => {
    const p = await createProduct(base, { STORE: 4 });
    await updateProduct(p.id, { ...base, name: 'Loud Bell', price: 9500 });
    const got = (await db.products.get(p.id))!;
    expect(got.name).toBe('Loud Bell');
    expect(got.price).toBe(9500);
    expect((await db.stock.get(levelId(p.id, 'STORE')))!.quantity).toBe(4);
  });

  it('cannot take another product\'s SKU', async () => {
    const p = await createProduct(base);
    const other = (await db.products.toArray()).find((x) => x.id !== p.id)!;
    await expect(updateProduct(p.id, { ...base, sku: other.sku })).rejects.toThrow(/Item code/);
  });
});

describe('findProductByCode', () => {
  it('finds by barcode or SKU, ignoring case, and misses unknown codes', async () => {
    const p = await createProduct(base);
    expect((await findProductByCode(base.barcode))?.id).toBe(p.id);
    expect((await findProductByCode('new-1'))?.id).toBe(p.id);
    expect(await findProductByCode('000')).toBeUndefined();
    expect(await findProductByCode('  ')).toBeUndefined();
  });
});

describe('item codes', () => {
  it('generates a category code when the code is blank, then the next free one', async () => {
    const a = await createProduct({ ...base, sku: '', barcode: '', category: 'Brakes' });
    const b = await createProduct({ ...base, sku: '  ', barcode: '', category: 'Brakes' });
    expect(a.sku).toMatch(/^BRK-\d{4}$/);
    expect(b.sku).toMatch(/^BRK-\d{4}$/);
    expect(b.sku).not.toBe(a.sku);
  });

  it('locks the code once the product has stock history, but not before', async () => {
    const free = await createProduct({ ...base, sku: 'FREE-1', barcode: '' });
    expect(await productHasHistory(free.id)).toBe(false);
    await updateProduct(free.id, { ...base, sku: 'FREE-2', barcode: '' });
    expect((await db.products.get(free.id))!.sku).toBe('FREE-2');

    const used = await createProduct({ ...base, sku: 'USED-1', barcode: '' }, { STORE: 3 });
    expect(await productHasHistory(used.id)).toBe(true);
    await expect(updateProduct(used.id, { ...base, sku: 'USED-2', barcode: '' })).rejects.toThrow(/locked/);
    await updateProduct(used.id, { ...base, sku: 'used-1', barcode: '', name: 'Renamed' });
    expect((await db.products.get(used.id))!.name).toBe('Renamed');
  });

  it('finds a product by its item code, ignoring case', async () => {
    const p = await createProduct({ ...base, sku: 'BRK-0042', barcode: '' });
    expect((await findProductByCode('brk-0042'))?.id).toBe(p.id);
  });
});
