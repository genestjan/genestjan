import * as A from '@/data/actions';
import { createProduct, updateProduct } from '@/data/inventoryActions';
import { freshDb, bySku, lvl } from './_fx';

beforeEach(async () => {
  await freshDb();
});

it('BUG-BUNDLE-1b: after the A<->B cycle is saved, selling A fails with a stock error on the bundle row itself', async () => {
  const pads = await bySku('BP-RES');
  const a = await createProduct({ sku: 'CYC-A', barcode: '', name: 'A', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 100, isSerialized: false, isBundle: true, bundleItems: [{ productId: pads.id, qty: 1 }], images: [] });
  const b = await createProduct({ sku: 'CYC-B', barcode: '', name: 'B', category: 'Kits', brand: '', unit: 'kit', cost: 0, price: 100, isSerialized: false, isBundle: true, bundleItems: [{ productId: a.id, qty: 1 }], images: [] });
  await expect(updateProduct(a.id, { ...a, bundleItems: [{ productId: b.id, qty: 1 }] })).rejects.toThrow();
  const err = await A.recordSale({ lines: [{ productId: a.id, qty: 1, unitPrice: 100 }], payments: [{ method: 'cash', amount: 100, ref: '' }], discount: 0 }).then(() => null, (e) => e);
  expect(err).toBeNull();
});

it('BUG-BUNDLE-3: turning a stocked product into a bundle strands its own stock (still counted, never sold)', async () => {
  const lube = await bySku('LB-CHAIN'); // store 6
  const pads = await bySku('BP-RES');
  let saved = true;
  try {
    await updateProduct(lube.id, { ...lube, isBundle: true, bundleItems: [{ productId: pads.id, qty: 1 }] });
  } catch {
    saved = false;
  }
  if (saved) await A.recordSale({ lines: [{ productId: lube.id, qty: 1, unitPrice: lube.price }], payments: [{ method: 'cash', amount: lube.price, ref: '' }], discount: 0 });
  expect({ saved, lubeStore: (await lvl(lube.id, 'STORE')).quantity }).toEqual({ saved: false, lubeStore: 6 });
});

// Voids and refunds are an owner design decision and are not built. When they are, write the proving test here.
it.todo('GAP-VOID: voiding a billed repair also returns stock, cash and the mechanic share');
it.todo('GAP-DEPOSIT-3: cancelling a job refunds its deposit');
