import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTestDb, db } from './db';
import { camelRow, cloudConfigured, isTransientError, PULL_TABLES, pullAll, pushOutbox, retryFailed, startSync, syncEnabled, syncStatus, toRpc, type RpcClient } from './sync';

const IDEM = '11111111-1111-4111-8111-111111111111';
const AT = '2026-03-01T09:00:00.000Z';

describe('toRpc: outbox action to RPC', () => {
  it('maps a sale and takes the location from the ledger rows', () => {
    const sale = { id: 's1' };
    const movements = [{ id: 'm1', from: 'WAREHOUSE' }];
    expect(toRpc('record_sale', { sale, movements }, IDEM, AT)).toEqual({
      fn: 'record_sale',
      args: { p_idem: IDEM, p_sale: sale, p_movements: movements, p_location: 'WAREHOUSE', p_client_at: AT },
    });
    expect(toRpc('record_sale', { sale, movements: [] }, IDEM, AT)!.args.p_location).toBe('STORE');
  });

  it('maps stock actions', () => {
    const movements = [{ id: 'm1' }];
    for (const a of ['transfer_stock', 'adjust_stock']) {
      expect(toRpc(a, { movements }, IDEM, AT)).toEqual({ fn: a, args: { p_idem: IDEM, p_movements: movements, p_client_at: AT } });
    }
    expect(toRpc('update_level', { id: 'p:STORE', bin: 'A1' }, IDEM, AT)).toEqual({ fn: 'update_level', args: { p_idem: IDEM, p_level: { id: 'p:STORE', bin: 'A1' } } });
  });

  it('maps product creation and CSV import to create_products', () => {
    const product = { id: 'p1' };
    expect(toRpc('create_product', { product, movements: [{ id: 'm' }] }, IDEM, AT)).toEqual({
      fn: 'create_products',
      args: { p_idem: IDEM, p_products: [product], p_levels: [], p_movements: [{ id: 'm' }], p_client_at: AT },
    });
    expect(toRpc('import_products', { products: [product], levels: [{ productId: 'p1' }], movements: [] }, IDEM, AT)!.args).toMatchObject({
      p_products: [product],
      p_levels: [{ productId: 'p1' }],
    });
  });

  it('maps purchase orders', () => {
    expect(toRpc('create_po', { id: 'po1' }, IDEM, AT)).toEqual({ fn: 'create_po', args: { p_idem: IDEM, p_po: { id: 'po1' } } });
    expect(toRpc('set_po_status', { id: 'po1', status: 'sent' }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_id: 'po1', p_status: 'sent' });
    expect(toRpc('receive_po', { po: { id: 'po1' }, movements: [{ id: 'm' }] }, IDEM, AT)).toEqual({
      fn: 'receive_po',
      args: { p_idem: IDEM, p_po_id: 'po1', p_movements: [{ id: 'm' }], p_client_at: AT },
    });
  });

  it('maps repair actions', () => {
    const wo = { id: 'w1' };
    expect(toRpc('approve_estimate_to_job', { wo }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_wo: wo, p_client_at: AT });
    expect(toRpc('create_job', wo, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_wo: wo, p_client_at: AT });
    expect(toRpc('save_estimate', { id: 'e1' }, IDEM, AT)).toEqual({ fn: 'save_estimate', args: { p_idem: IDEM, p_est: { id: 'e1' } } });
    expect(toRpc('reschedule_job', { id: 'w1', mechanicId: 'm1', bay: 'Bay 1', start: 'a', end: 'b' }, IDEM, AT)!.args).toEqual({
      p_idem: IDEM, p_id: 'w1', p_mechanic_id: 'm1', p_bay: 'Bay 1', p_start: 'a', p_end: 'b',
    });
    expect(toRpc('set_job_status', { id: 'w1', to: 'ready' }, IDEM, AT)).toEqual({
      fn: 'set_job_status',
      args: { p_idem: IDEM, p_id: 'w1', p_to: 'ready', p_client_at: AT },
    });
    expect(toRpc('toggle_timer', { id: 'w1' }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_id: 'w1', p_client_at: AT });
    expect(toRpc('add_job_part', { id: 'w1', productId: 'p1', qty: 2 }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_id: 'w1', p_product_id: 'p1', p_qty: 2 });
    expect(toRpc('add_job_labor', { id: 'w1', serviceId: 'sv1', qty: 2 }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_id: 'w1', p_service_id: 'sv1', p_qty: 2 });
    expect(toRpc('update_job', { id: 'w1', intakeNotes: 'x', deposit: 5 }, IDEM, AT)!.args).toEqual({
      p_idem: IDEM, p_id: 'w1', p_patch: { intakeNotes: 'x', deposit: 5 },
    });
  });

  it('maps billing, notifications and shifts', () => {
    const sale = { id: 's1', workOrderId: 'w1' };
    expect(toRpc('complete_repair_billing', { sale, movements: [] }, IDEM, AT)).toEqual({
      fn: 'complete_repair_billing',
      args: { p_idem: IDEM, p_sale: sale, p_movements: [], p_client_at: AT },
    });
    expect(toRpc('log_notification', { id: 'n1' }, IDEM, AT)!.fn).toBe('log_notification');
    expect(toRpc('open_shift', { id: 'sh1' }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_row: { id: 'sh1' } });
    expect(toRpc('close_shift', { id: 'sh1', countedCash: 5000 }, IDEM, AT)!.args).toEqual({ p_idem: IDEM, p_id: 'sh1', p_counted: 5000, p_client_at: AT });
  });

  it('maps the money actions (bills, cash entries, accounts, expenses, labour share)', () => {
    const bill = { id: 'b1', supplierId: 's1', poId: 'po1', amount: 500, paid: 0, dueDate: AT, status: 'open', notes: 'PO-1', createdAt: AT };
    expect(toRpc('add_bill', bill, IDEM, AT)).toEqual({ fn: 'add_bill', args: { p_idem: IDEM, p_bill: bill } });
    // payBill, payExpense, recordCash, transferCash and payMechanic all log add_cash_entry
    for (const refType of ['bill', 'expense', 'payout', 'deposit', 'transfer', 'manual']) {
      const entry = { id: `ce-${refType}`, date: AT, direction: 'out', accountId: 'bank', amount: 100, category: 'other', refType, refId: 'x', note: '', staffId: null };
      expect(toRpc('add_cash_entry', entry, IDEM, AT)).toEqual({ fn: 'add_cash_entry', args: { p_idem: IDEM, p_entry: entry } });
    }
    const acct = { id: 'cash', openingBalance: 25000, openingDate: AT };
    expect(toRpc('save_account', acct, IDEM, AT)).toEqual({ fn: 'save_account', args: { p_idem: IDEM, p_row: acct } });
    const exp = { id: 'ex1', name: 'Rent', category: 'rent', amount: 9000, frequency: 'monthly', nextDue: AT, accountId: 'bank', active: true };
    expect(toRpc('save_expense', exp, IDEM, AT)).toEqual({ fn: 'save_expense', args: { p_idem: IDEM, p_row: exp } });
    expect(toRpc('set_job_labor_share', { id: 'w1', pct: 100 }, IDEM, AT)).toEqual({ fn: 'set_job_labor_share', args: { p_idem: IDEM, p_id: 'w1', p_pct: 100 } });
    expect(toRpc('set_job_labor_share', { id: 'w1', pct: null }, IDEM, AT)!.args.p_pct).toBeNull();
  });

  it('sends terms, labour share and the split in the payloads the server reads', () => {
    const po = { id: 'po1', terms: 'net30', items: [] };
    expect(toRpc('create_po', po, IDEM, AT)!.args.p_po).toBe(po);
    const wo = { id: 'w1', deposit: 500, laborSharePct: 100 };
    expect(toRpc('approve_estimate_to_job', { wo }, IDEM, AT)!.args.p_wo).toBe(wo);
    expect(toRpc('create_job', wo, IDEM, AT)!.args.p_wo).toBe(wo);
    const sale = { id: 's1', workOrderId: 'w1', labor: { mechanicId: 'm', pct: 65, net: 889, mechanic: 578, shop: 311 } };
    expect(toRpc('complete_repair_billing', { sale, movements: [] }, IDEM, AT)!.args.p_sale).toBe(sale);
    // staff and supplier edits carry laborSharePct / terms through the generic upsert
    expect(toRpc('upsert_staff', { id: 'm', laborSharePct: 100 }, IDEM, AT)!.args.p_row).toEqual({ id: 'm', laborSharePct: 100 });
    expect(toRpc('update_supplier', { id: 's1', terms: 'net60' }, IDEM, AT)!.args.p_row).toEqual({ id: 's1', terms: 'net60' });
  });

  it('maps catalogue edits to upsert_row and supplier price deletes to delete_row', () => {
    const cases: [string, string][] = [
      ['upsert_customer', 'customers'], ['save_customer', 'customers'], ['upsert_bike', 'customer_bikes'], ['save_bike', 'customer_bikes'],
      ['update_settings', 'settings'], ['upsert_staff', 'staff'], ['upsert_service', 'services'], ['create_supplier', 'suppliers'],
      ['update_supplier', 'suppliers'], ['save_supplier_product', 'supplier_products'], ['update_product', 'products'],
    ];
    for (const [action, table] of cases) {
      expect(toRpc(action, { id: 'x' }, IDEM, AT)).toEqual({ fn: 'upsert_row', args: { p_idem: IDEM, p_table: table, p_row: { id: 'x' } } });
    }
    expect(toRpc('delete_supplier_product', { id: 'sp1' }, IDEM, AT)).toEqual({
      fn: 'delete_row',
      args: { p_idem: IDEM, p_table: 'supplier_products', p_id: 'sp1' },
    });
  });

  it('returns null for an unknown action and always carries the idempotency key', () => {
    expect(toRpc('frobnicate', {}, IDEM, AT)).toBeNull();
    expect(toRpc('toggle_timer', { id: 'w' }, IDEM, AT)!.args.p_idem).toBe(IDEM);
  });
});

describe('isTransientError', () => {
  it('retries only the network, 401, 408, 429, 5xx without a SQLSTATE, passing database states and BK020; parks the rest (H3)', () => {
    expect(isTransientError({ message: 'TypeError: Failed to fetch' }, 0)).toBe(true);
    expect(isTransientError({ message: 'Load failed' }, 0)).toBe(true);
    expect(isTransientError({ message: 'JWT expired' }, 401)).toBe(true);
    expect(isTransientError({ message: 'Invalid JWT' }, 401)).toBe(true);
    expect(isTransientError({ message: 'JWT expired', code: 'PGRST301' }, 400)).toBe(true);
    expect(isTransientError({ message: 'timeout' }, 408)).toBe(true);
    expect(isTransientError({ message: 'slow down' }, 429)).toBe(true);
    expect(isTransientError({ message: 'Service unavailable' }, 503)).toBe(true);
    expect(isTransientError({ message: 'Could not connect', code: 'PGRST001' }, 503)).toBe(true);
    // the login is not linked yet (or that person was switched off): wait, never park the queue
    expect(isTransientError({ message: 'This login is not linked to an active staff member', code: 'BK020' }, 400)).toBe(true);
    // passing database states, retried on purpose
    expect(isTransientError({ message: 'deadlock detected', code: '40P01' }, 500)).toBe(true);
    expect(isTransientError({ message: 'canceling statement due to statement timeout', code: '57014' }, 500)).toBe(true);
    // real answers from the database park the row
    expect(isTransientError({ message: 'Only 1 available in store', code: 'BK001' }, 400)).toBe(false);
    expect(isTransientError({ message: 'Your role (cashier) cannot do this', code: '42501' }, 403)).toBe(false);
    expect(isTransientError({ message: 'That job is assigned to another mechanic', code: 'BK021' }, 400)).toBe(false);
    expect(isTransientError({ message: 'permission denied for table stock_levels', code: '42501' }, 403)).toBe(false);
    expect(isTransientError({ message: 'Your role (not signed in) cannot do this', code: '42501' }, 403)).toBe(false);
    expect(isTransientError({ message: 'division by zero', code: '22012' }, 500)).toBe(false);
    expect(isTransientError({ message: 'duplicate key value', code: '23505' }, 409)).toBe(false);
    expect(isTransientError({ message: 'Could not find the function', code: 'PGRST202' }, 404)).toBe(false);
    expect(isTransientError({ message: 'Bad request' }, 400)).toBe(false);
    expect(isTransientError(null, 0)).toBe(false);
  });
});

describe('pushOutbox', () => {
  beforeEach(() => {
    useTestDb(`sync-${Math.random()}`);
  });

  const add = (action: string, payload: unknown) =>
    db.outbox.add({ action, payload, createdAt: AT, syncedAt: null, error: null });

  it('sends rows in order, marks them synced and reuses the same idempotency key on retry', async () => {
    await add('toggle_timer', { id: 'w1' });
    await add('set_job_status', { id: 'w1', to: 'ready' });
    const seen: { fn: string; idem: string }[] = [];
    let offline = true;
    const client: RpcClient = {
      rpc: async (fn, args) => {
        if (offline) return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
        seen.push({ fn, idem: args.p_idem as string });
        return { data: { ok: true }, error: null, status: 200 };
      },
    };
    const first = await pushOutbox(client);
    expect(first.stopped).toBe(true);
    const stamped = (await db.outbox.toArray()).map((r) => (r as { idem?: string }).idem);
    expect(stamped[0]).toBeTruthy();
    expect(stamped[1]).toBeUndefined(); // stopped at the first row, so order is kept

    offline = false;
    const second = await pushOutbox(client);
    expect(second).toMatchObject({ pushed: 2, failed: 0, stopped: false });
    expect(seen.map((s) => s.fn)).toEqual(['toggle_timer', 'set_job_status']);
    expect(seen[0].idem).toBe(stamped[0]);
    expect((await db.outbox.toArray()).every((r) => r.syncedAt)).toBe(true);
  });

  it('parks a rejected row with its error, carries on, and can retry it later', async () => {
    await add('record_sale', { sale: { id: 's1' }, movements: [] });
    await add('toggle_timer', { id: 'w1' });
    await add('mystery', {});
    const client: RpcClient = {
      rpc: async (fn) =>
        fn === 'record_sale'
          ? { data: null, error: { message: 'Only 0 available in store', code: 'BK001' }, status: 400 }
          : { data: { ok: true }, error: null, status: 200 },
    };
    const res = await pushOutbox(client);
    expect(res).toMatchObject({ pushed: 1, failed: 2, stopped: false });
    const rows = await db.outbox.orderBy('id').toArray();
    expect(rows[0].error).toContain('Only 0 available');
    expect(rows[0].syncedAt).toBeNull();
    expect(rows[1].syncedAt).not.toBeNull();
    expect(rows[2].error).toContain('Unknown action');
    expect((await syncStatus()).failed).toBe(2);
    expect(await retryFailed()).toBe(2);
    expect((await syncStatus()).pending).toBe(2);
  });
});

describe('pushOutbox classification and session guard', () => {
  beforeEach(() => {
    useTestDb(`sync-${Math.random()}`);
  });
  const add = (action: string, payload: unknown) => db.outbox.add({ action, payload, createdAt: AT, syncedAt: null, error: null });
  const reply = (status: number, message: string, code?: string): RpcClient => ({
    rpc: async () => ({ data: null, error: { message, code }, status }),
  });

  it.each([
    [401, 'JWT expired', undefined],
    [400, 'This login is not linked to an active staff member', 'BK020'],
    [0, 'TypeError: Failed to fetch', undefined],
    [503, 'Service unavailable', undefined],
  ])('stops and keeps rows unsynced and unparked on %i %s', async (status, message, code) => {
    await add('toggle_timer', { id: 'w1' });
    await add('set_job_status', { id: 'w1', to: 'ready' });
    const res = await pushOutbox(reply(status, message, code));
    expect(res).toMatchObject({ pushed: 0, failed: 0, stopped: true });
    const rows = await db.outbox.orderBy('id').toArray();
    expect(rows.every((r) => r.syncedAt === null && !r.error)).toBe(true);
    expect((await syncStatus()).failed).toBe(0);
    expect((await syncStatus()).pending).toBe(2);
  });

  it('parks only a genuine business error and keeps going', async () => {
    await add('record_sale', { sale: { id: 's1' }, movements: [] });
    await add('toggle_timer', { id: 'w1' });
    const client: RpcClient = {
      rpc: async (fn) =>
        fn === 'record_sale'
          ? { data: null, error: { message: 'Only 0 available in store', code: 'BK001' }, status: 400 }
          : { data: { ok: true }, error: null, status: 200 },
    };
    expect(await pushOutbox(client)).toMatchObject({ pushed: 1, failed: 1, stopped: false });
  });

  it('parks a role refusal (signed in, wrong role)', async () => {
    await add('upsert_staff', { id: 'x' });
    expect(await pushOutbox(reply(403, 'Your role (cashier) cannot do this'))).toMatchObject({ failed: 1, stopped: false });
  });

  it('sends nothing without a signed-in session', async () => {
    await add('toggle_timer', { id: 'w1' });
    let calls = 0;
    const client: RpcClient = {
      rpc: async () => {
        calls++;
        return { data: { ok: true }, error: null, status: 200 };
      },
      auth: { getSession: async () => ({ data: { session: null } }) },
    };
    expect(await pushOutbox(client)).toMatchObject({ pushed: 0, stopped: true, error: 'Sign in to sync' });
    expect(calls).toBe(0);
    expect((await syncStatus()).pending).toBe(1);
    client.auth = { getSession: async () => ({ data: { session: { user: {} } } }) };
    expect(await pushOutbox(client)).toMatchObject({ pushed: 1 });
    expect(calls).toBe(1);
  });

  it('pulls nothing without a signed-in session', async () => {
    let queried = false;
    const client = {
      auth: { getSession: async () => ({ data: { session: null } }) },
      from: () => {
        queried = true;
        throw new Error('should not query');
      },
    };
    const res = await pullAll(client as unknown as Parameters<typeof pullAll>[0]);
    expect(res).toEqual({ rows: 0, error: 'Sign in to sync' });
    expect(queried).toBe(false);
  });
});

describe('cloudConfigured', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('is false without keys and true when the URL and key are set', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    expect(cloudConfigured()).toBe(false);
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
    expect(cloudConfigured()).toBe(false);
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    expect(cloudConfigured()).toBe(true);
  });
});

describe('sync is a no-op without Supabase keys', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('does nothing and reports disabled', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    expect(syncEnabled()).toBe(false);
    const stop = startSync();
    expect(typeof stop).toBe('function');
    stop();
    expect((await syncStatus()).enabled).toBe(false);
  });
});

describe('pull row mapping', () => {
  const t = (remote: string) => PULL_TABLES.find((x) => x.remote === remote)!;

  it('camelCases keys and normalises dates', () => {
    expect(camelRow({ id: 'a', created_at: '2026-03-01T09:00:00+00:00', updated_at: 'x', is_bundle: true })).toEqual({
      id: 'a', createdAt: '2026-03-01T09:00:00.000Z', isBundle: true,
    });
  });

  it('round-trips product photos: outbox upsert out, products row back in', () => {
    const images = ['data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,BBBB'];
    expect(toRpc('update_product', { id: 'p1', images }, IDEM, AT)).toEqual({ fn: 'upsert_row', args: { p_idem: IDEM, p_table: 'products', p_row: { id: 'p1', images } } });
    expect(toRpc('create_product', { product: { id: 'p1', images }, movements: [] }, IDEM, AT)!.args.p_products).toEqual([{ id: 'p1', images }]);
    expect(t('products').fromRow({ id: 'p1', cost: '5', price: '9', images }).images).toEqual(images);
    expect(t('products').fromRow({ id: 'p2', cost: 1, price: 2, images: null }).images).toEqual([]);
  });

  it('rebuilds stock ids, movements and nested documents', () => {
    expect(t('stock_levels').fromRow({ product_id: 'p1', location: 'STORE', quantity: 3, reserved: 1, reorder_point: 2, bin: 'A' })).toEqual({
      id: 'p1:STORE', productId: 'p1', location: 'STORE', quantity: 3, reserved: 1, reorderPoint: 2, bin: 'A',
    });
    expect(
      t('stock_movements').fromRow({ id: 'm', product_id: 'p', from_location: 'STORE', to_location: null, qty: 1, reason: 'sale', ref_id: 's', staff_id: null, note: '', created_at: AT }),
    ).toMatchObject({ id: 'm', from: 'STORE', to: null, refId: 's' });
    const po = t('purchase_orders').fromRow({
      id: 'po', po_no: 'PO-1', purchase_order_items: [
        { line_no: 2, product_id: 'b', qty: 1, unit_cost: '5', received_qty: 0 },
        { line_no: 1, product_id: 'a', qty: 2, unit_cost: 7, received_qty: 1 },
      ],
    });
    expect(po.items.map((i: { productId: string }) => i.productId)).toEqual(['a', 'b']);
    const sale = t('sales').fromRow({
      id: 's', receipt_no: 'R-1', subtotal: 100, discount: 0, total: 100, change: 0,
      sale_items: [{ line_no: 1, product_id: null, name: 'Labour', qty: 1, unit_price: 100, serial: '', kind: 'labor' }],
      payments: [{ line_no: 1, method: 'cash', amount: 100, ref: '' }],
    });
    expect(sale.lines[0]).toMatchObject({ productId: null, kind: 'labor' });
    expect(sale.payments).toEqual([{ method: 'cash', amount: 100, ref: '' }]);
    const wo0 = t('work_orders').fromRow({ id: 'w0', job_no: 'J-0', deposit: 0, labor_share_pct: 100, work_order_items: [] });
    expect(wo0.laborSharePct).toBe(100);
    expect(t('work_orders').fromRow({ id: 'w9', job_no: 'J-9', deposit: 0, labor_share_pct: null, work_order_items: [] }).laborSharePct).toBeNull();
    const wo = t('work_orders').fromRow({
      id: 'w', job_no: 'J-1', deposit: 5, scheduled_start: AT,
      work_order_items: [{ id: 'l1', line_no: 1, kind: 'part', ref_id: 'p', name: 'Chain', qty: 1, unit_price: 9, duration_mins: 0, short: true }],
    });
    expect(wo.lines[0]).toEqual({ id: 'l1', kind: 'part', refId: 'p', name: 'Chain', qty: 1, unitPrice: 9, durationMins: 0, short: true });
    expect(wo.scheduledStart).toBe(AT);
  });

  it('maps the new columns: labour share, terms and the sale split', () => {
    expect(t('staff').fromRow({ id: 'm', user_id: 'u', name: 'M', role: 'mechanic', labor_share_pct: 100 })).toMatchObject({ id: 'm', laborSharePct: 100 });
    expect(t('suppliers').fromRow({ id: 's', name: 'S', reliability: '0.9', terms: 'net30' })).toMatchObject({ terms: 'net30', reliability: 0.9 });
    expect(t('purchase_orders').fromRow({ id: 'po', po_no: 'PO-1', terms: 'cash_on_order', purchase_order_items: [] })).toMatchObject({ terms: 'cash_on_order', items: [] });
    const labor = { mechanicId: 'm', pct: 65, net: 889, mechanic: 578, shop: 311 };
    expect(t('sales').fromRow({ id: 's', receipt_no: 'R-1', subtotal: 1, discount: 0, total: 1, change: 0, labor, sale_items: [], payments: [] }).labor).toEqual(labor);
    expect(t('sales').fromRow({ id: 's', receipt_no: 'R-2', subtotal: 1, discount: 0, total: 1, change: 0, labor: null, sale_items: [], payments: [] }).labor).toBeNull();
  });

  it('pulls the owner-only money tables into the local tables, with camelCase keys, ISO dates and number money', () => {
    const at = '2026-03-01T09:00:00+00:00';
    const iso = '2026-03-01T09:00:00.000Z';
    expect(t('accounts')).toMatchObject({ local: 'accounts' });
    expect(t('accounts').fromRow({ id: 'cash', name: 'Cash drawer', opening_balance: '25000', opening_date: at, updated_at: at })).toEqual({
      id: 'cash', name: 'Cash drawer', openingBalance: 25000, openingDate: iso,
    });
    expect(t('bills').local).toBe('bills');
    expect(t('bills').fromRow({ id: 'b1', supplier_id: 's1', po_id: 'po1', amount: '500', paid: '200', due_date: at, status: 'partial', notes: 'PO-1', created_at: at, updated_at: at })).toEqual({
      id: 'b1', supplierId: 's1', poId: 'po1', amount: 500, paid: 200, dueDate: iso, status: 'partial', notes: 'PO-1', createdAt: iso,
    });
    expect(t('planned_expenses').local).toBe('expenses');
    expect(t('planned_expenses').fromRow({ id: 'ex1', name: 'Rent', category: 'rent', amount: '9000', frequency: 'monthly', next_due: at, account_id: 'bank', active: true, updated_at: at })).toEqual({
      id: 'ex1', name: 'Rent', category: 'rent', amount: 9000, frequency: 'monthly', nextDue: iso, accountId: 'bank', active: true,
    });
    expect(t('cash_entries').local).toBe('cashEntries');
    expect(t('cash_entries').fromRow({ id: 'ce1', date: at, direction: 'out', account_id: 'bank', amount: '1000', category: 'supplier', ref_type: 'bill', ref_id: 'b1', note: '', staff_id: null, updated_at: at })).toEqual({
      id: 'ce1', date: iso, direction: 'out', accountId: 'bank', amount: 1000, category: 'supplier', refType: 'bill', refId: 'b1', note: '', staffId: null,
    });
  });

  it('writes pulled money rows into Dexie', async () => {
    useTestDb(`sync-${Math.random()}`);
    const at = '2026-03-01T09:00:00+00:00';
    const client = {
      from: (table: string) => ({
        select: () => ({ gte: () => ({ order: () => ({ order: () => ({ range: async () => ({
          data: table === 'bills' ? [{ id: 'b1', supplier_id: 's1', po_id: null, amount: 500, paid: 0, due_date: at, status: 'open', notes: '', created_at: at, updated_at: at }]
            : table === 'cash_entries' ? [{ id: 'ce1', date: at, direction: 'in', account_id: 'cash', amount: 100, category: 'deposit', ref_type: 'deposit', ref_id: 'w1', note: '', staff_id: null, updated_at: at }]
            : [],
          error: null,
        }) }) }) }) }),
      }),
    };
    const res = await pullAll(client as unknown as Parameters<typeof pullAll>[0]);
    expect(res.error).toBeUndefined();
    expect((await db.bills.get('b1'))?.amount).toBe(500);
    expect((await db.cashEntries.get('ce1'))?.accountId).toBe('cash');
  });
});
