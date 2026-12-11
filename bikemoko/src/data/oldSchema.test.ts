// The new app against the OLD cloud schema (v1 + v2 + product photos, git b7aff44), before the owner runs schema.sql again.
// That cloud has no whoami, owner_staff_secrets, create_join_code, redeem_join_code, claim_device_code or add_job_labor,
// bootstrap_import has no setup-code argument, and sale_items.unit_cost, payments.is_deposit, planned_expenses.anchor_day and
// sales.review_stock do not exist. PostgREST answers a missing function with PGRST202 (404) and a missing column with 42703.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, useTestDb, type OutboxRow } from './db';
import {
  CLOUD_UPDATE_NEEDED, PULL_TABLES, STAFF_COLUMNS, cloudLacksWhoami, deviceLogin, isMissingColumn, isMissingFunction, pullAll, pushOutbox,
  refreshWhoami, saveDeviceLogin, syncStatus, toRpc, type RpcClient,
} from './sync';
import { deviceModeFor } from '@/app/session';

type Resp = { data: unknown; error: { message: string; code?: string } | null; status: number };
const NO_FN = (fn: string): Resp => ({
  data: null,
  error: { code: 'PGRST202', message: `Could not find the function public.${fn} without parameters in the schema cache` },
  status: 404,
});
const OK: Resp = { data: { ok: true }, error: null, status: 200 };

/** Public RPCs in the b7aff44 schema: name -> [argument names, how many have defaults]. Dumped from pg_proc after loading it. */
const OLD_RPCS: Record<string, [string[], number]> = {
  add_bill: [['p_idem', 'p_bill'], 0],
  add_cash_entry: [['p_idem', 'p_entry'], 0],
  add_job_part: [['p_idem', 'p_id', 'p_product_id', 'p_qty', 'p_item_id'], 1],
  adjust_stock: [['p_idem', 'p_movements', 'p_client_at'], 1],
  approve_estimate_to_job: [['p_idem', 'p_wo', 'p_client_at', 'p_deposit_account'], 2],
  bootstrap_import: [['p_idem', 'p_data'], 0],
  close_shift: [['p_idem', 'p_id', 'p_counted', 'p_client_at'], 1],
  complete_repair_billing: [['p_idem', 'p_sale', 'p_movements', 'p_client_at'], 2],
  create_job: [['p_idem', 'p_wo', 'p_client_at'], 1],
  create_po: [['p_idem', 'p_po'], 0],
  create_products: [['p_idem', 'p_products', 'p_levels', 'p_movements', 'p_client_at'], 3],
  delete_row: [['p_idem', 'p_table', 'p_id'], 0],
  link_my_login: [['p_staff_id', 'p_pin'], 0],
  log_notification: [['p_idem', 'p_row'], 0],
  open_shift: [['p_idem', 'p_row'], 0],
  receive_po: [['p_idem', 'p_po_id', 'p_movements', 'p_client_at'], 1],
  record_sale: [['p_idem', 'p_sale', 'p_movements', 'p_location', 'p_client_at'], 3],
  reschedule_job: [['p_idem', 'p_id', 'p_mechanic_id', 'p_bay', 'p_start', 'p_end'], 0],
  save_account: [['p_idem', 'p_row'], 0],
  save_estimate: [['p_idem', 'p_est'], 0],
  save_expense: [['p_idem', 'p_row'], 0],
  set_job_labor_share: [['p_idem', 'p_id', 'p_pct'], 0],
  set_job_status: [['p_idem', 'p_id', 'p_to', 'p_client_at'], 1],
  set_po_status: [['p_idem', 'p_id', 'p_status'], 0],
  toggle_timer: [['p_idem', 'p_id', 'p_client_at'], 1],
  transfer_stock: [['p_idem', 'p_movements', 'p_client_at'], 1],
  unlinked_staff: [[], 0],
  update_job: [['p_idem', 'p_id', 'p_patch'], 0],
  update_level: [['p_idem', 'p_level'], 0],
  upsert_row: [['p_idem', 'p_table', 'p_row'], 0],
};

/** Columns of the old staff table (v1 + labor_share_pct from v2). */
const OLD_STAFF = ['id', 'user_id', 'name', 'role', 'pin', 'skills', 'daily_capacity_mins', 'color', 'active', 'updated_at', 'labor_share_pct'];

const ACTIONS = [
  'upsert_customer', 'save_customer', 'upsert_bike', 'save_bike', 'update_settings', 'upsert_staff', 'upsert_service', 'create_supplier',
  'update_supplier', 'save_supplier_product', 'update_product', 'record_sale', 'transfer_stock', 'adjust_stock', 'update_level', 'create_product',
  'import_products', 'create_po', 'set_po_status', 'receive_po', 'save_estimate', 'approve_estimate_to_job', 'create_job', 'reschedule_job',
  'set_job_status', 'toggle_timer', 'add_job_labor', 'add_job_part', 'update_job', 'complete_repair_billing', 'log_notification', 'open_shift',
  'close_shift', 'add_bill', 'add_cash_entry', 'save_account', 'save_expense', 'set_job_labor_share', 'delete_supplier_product',
  'void_sale', 'refund_sale', 'refund_deposit', 'mark_sale_reviewed',
];

const add = (action: string, payload: unknown) => db.outbox.add({ action, payload, createdAt: new Date().toISOString(), syncedAt: null, error: null });
const rowsOf = () => db.outbox.orderBy('id').toArray() as Promise<(OutboxRow & { waiting?: string | null })[]>;

/** Fake pull client: `answer(table, cols)` per request; records the selects it was asked for. */
function pullClient(answer: (t: string, cols: string) => { data: unknown[] | null; error: { message: string; code?: string } | null; status: number }, rpc?: RpcClient['rpc']) {
  const asked: string[] = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    rpc,
    from: (t: string) => ({
      select: (cols: string) => ({
        gte: () => ({ order: () => ({ order: () => ({ range: async () => { asked.push(`${t}:${cols}`); return answer(t, cols); } }) }) }),
      }),
    }),
  };
  return { client, asked };
}
const now = () => new Date().toISOString();

beforeEach(() => {
  useTestDb(`old-${Math.random()}`);
  localStorage.clear();
});

describe('every outbox action against the old RPC signatures', () => {
  it('only add_job_labor and the v5 void and refund calls are missing; every other call fits the old argument names exactly', () => {
    const missing: string[] = [];
    for (const action of ACTIONS) {
      const call = toRpc(action, { id: 'x', po: { id: 'p' }, wo: { id: 'w' }, sale: { id: 's' }, product: { id: 'p' } }, 'idem', now());
      expect(call, action).not.toBeNull();
      const sig = OLD_RPCS[call!.fn];
      if (!sig) {
        missing.push(call!.fn);
        continue;
      }
      const [params, defaults] = sig;
      const keys = Object.keys(call!.args);
      expect(keys.filter((k) => !params.includes(k)), `${action}: arguments the old ${call!.fn} does not have`).toEqual([]);
      const required = params.slice(0, params.length - defaults);
      expect(required.filter((k) => !keys.includes(k)), `${action}: required arguments not sent`).toEqual([]);
    }
    expect(missing).toEqual(['add_job_labor', 'void_sale', 'refund_sale', 'refund_deposit', 'mark_sale_reviewed']);
  });

  it('the staff pull only names columns the old staff table has', () => {
    expect(STAFF_COLUMNS.split(',').filter((c) => !OLD_STAFF.includes(c))).toEqual([]);
  });
});

describe('(a) devices that were already linked are not locked out', () => {
  it('no whoami in the cloud: the remembered login (none, from the old app) is kept, so the device stays open', async () => {
    const c: RpcClient = { rpc: async (fn) => NO_FN(fn) };
    expect(await refreshWhoami(c)).toBeNull();
    expect(deviceLogin()).toBeNull();
    expect(cloudLacksWhoami()).toBe(true);
    expect(deviceModeFor(true, deviceLogin())).toEqual({ mode: 'open', staffId: null });
  });

  it('a login remembered earlier is never wiped by a missing whoami', async () => {
    const before = { userId: 'u1', staffId: 's1', role: 'cashier' as const, name: 'Cathy' };
    saveDeviceLogin(before);
    expect(await refreshWhoami({ rpc: async (fn) => NO_FN(fn) })).toEqual(before);
    expect(deviceLogin()).toEqual(before);
    expect(await refreshWhoami({ rpc: async () => ({ data: { userId: 'u1', staffId: 's1', role: 'cashier' }, error: null, status: 200 }) })).toMatchObject({ staffId: 's1' });
    expect(cloudLacksWhoami()).toBe(false);
  });

  it('pull with an unknown login keeps the PINs on this device and never asks for owner_staff_secrets', async () => {
    await db.staff.put({ id: 's1', name: 'Cathy', role: 'cashier', pin: '5930', skills: [], dailyCapacityMins: 0, color: '#fff', active: true } as never);
    const rpcCalls: string[] = [];
    const p = pullClient(
      (t) => ({ data: t === 'staff' ? [{ id: 's1', name: 'Cathy', role: 'cashier', skills: [], daily_capacity_mins: 0, color: '#fff', active: true, labor_share_pct: 65, updated_at: now() }] : [], error: null, status: 200 }),
      async (fn) => { rpcCalls.push(fn); return NO_FN(fn); },
    );
    const res = await pullAll(p.client as never, undefined, null);
    expect(res.error).toBeUndefined();
    expect((await db.staff.get('s1'))!.pin).toBe('5930');
    expect(rpcCalls).toEqual([]);
  });
});

describe('PINs on the old cloud (it has no owner_staff_secrets, so the staff row is the only way they arrive)', () => {
  const staffRow = (pin?: string) => ({ id: 's2', name: 'New Cashier', role: 'cashier', skills: [], daily_capacity_mins: 0, color: '#fff', active: true, labor_share_pct: 65, updated_at: now(), ...(pin === undefined ? {} : { pin }) });

  it('whoami missing: the staff pull also asks for pin and a person new to this device arrives with their PIN', async () => {
    await refreshWhoami({ rpc: async (fn) => NO_FN(fn) });
    const p = pullClient((t, cols) => ({ data: t === 'staff' ? [staffRow(cols.split(',').includes('pin') ? '5930' : undefined)] : [], error: null, status: 200 }));
    expect((await pullAll(p.client as never, undefined, null)).error).toBeUndefined();
    expect(p.asked[0]).toBe(`staff:${STAFF_COLUMNS},pin`);
    expect((await db.staff.get('s2'))!.pin).toBe('5930');
  });

  it('current cloud (whoami answers) or a passing whoami error: pin is never asked for and never arrives', async () => {
    await refreshWhoami({ rpc: async () => ({ data: null, error: { message: 'Failed to fetch' }, status: 0 }) });
    expect(cloudLacksWhoami()).toBe(false);
    const p = pullClient((t, cols) => ({ data: t === 'staff' ? [staffRow(cols.split(',').includes('pin') ? '5930' : undefined)] : [], error: null, status: 200 }));
    await pullAll(p.client as never, undefined, null);
    expect(p.asked[0]).toBe(`staff:${STAFF_COLUMNS}`);
    expect((await db.staff.get('s2'))!.pin).toBe('');
    // A known staff phone on the current cloud still ends with no PINs.
    await refreshWhoami({ rpc: async () => ({ data: { userId: 'u1', staffId: 's2', role: 'cashier' }, error: null, status: 200 }) });
    await db.staff.update('s2', { pin: '1357' });
    await pullAll(pullClient(() => ({ data: [], error: null, status: 200 })).client as never, undefined, { userId: 'u1', staffId: 's2', role: 'cashier' });
    expect((await db.staff.get('s2'))!.pin).toBe('');
  });
});

describe('(b) pulls work on the old schema', () => {
  beforeEach(async () => {
    await refreshWhoami({ rpc: async () => ({ data: null, error: { message: 'offline' }, status: 0 }) }); // flag off
  });

  it('a missing column (42703) falls back to * for that table, and pin / user_id are still dropped', async () => {
    const p = pullClient((t, cols) => {
      if (t === 'staff' && cols !== '*') return { data: null, error: { code: '42703', message: 'column staff.some_new_column does not exist' }, status: 400 };
      if (t === 'staff') return { data: [{ id: 's1', user_id: 'u9', name: 'Cathy', role: 'cashier', pin: '5930', skills: [], daily_capacity_mins: 0, color: '#fff', active: true, labor_share_pct: 65, updated_at: now() }], error: null, status: 200 };
      return { data: [], error: null, status: 200 };
    });
    const res = await pullAll(p.client as never, undefined, null);
    expect(res.error).toBeUndefined();
    expect(p.asked.filter((a) => a.startsWith('staff:'))).toEqual([`staff:${STAFF_COLUMNS}`, 'staff:*']);
    const s = (await db.staff.get('s1')) as unknown as Record<string, unknown>;
    expect(s.name).toBe('Cathy');
    expect(s.userId).toBeUndefined();
    expect(s.pin).toBe('5930'); // the old cloud sends PINs, as it did for the app before
    expect(p.asked.length).toBe(PULL_TABLES.length + 1);
  });

  it('PGRST204 also falls back; a permission error (42501) never widens the select', async () => {
    expect(isMissingColumn({ code: 'PGRST204', message: "Could not find the 'x' column" })).toBe(true);
    expect(isMissingColumn({ code: '42501', message: 'permission denied for table staff' })).toBe(false);
    const p = pullClient((t) => (t === 'staff' ? { data: null, error: { code: '42501', message: 'permission denied for table staff' }, status: 401 } : { data: [], error: null, status: 200 }));
    const res = await pullAll(p.client as never, undefined, null);
    expect(res.error).toContain('permission denied');
    expect(p.asked).toEqual([`staff:${STAFF_COLUMNS}`]);
  });

  it('old sale rows without unit_cost or is_deposit still map', () => {
    const sales = PULL_TABLES.find((t) => t.remote === 'sales')!;
    const r = sales.fromRow({
      id: 's1', receipt_no: 'R-1', subtotal: 100, discount: 0, total: 100, change: 0, created_at: now(), updated_at: now(),
      sale_items: [{ line_no: 1, product_id: 'p', name: 'P', qty: 1, unit_price: 100, serial: null, kind: 'product' }],
      payments: [{ line_no: 1, method: 'cash', amount: 100, ref: '' }],
    });
    expect(r.lines[0]).not.toHaveProperty('unitCost');
    expect(r.payments[0]).not.toHaveProperty('isDeposit');
  });
});

describe('(c) a change the old cloud cannot take waits for the update instead of failing', () => {
  it('recognises PostgREST function-not-found', () => {
    expect(isMissingFunction({ code: 'PGRST202', message: 'x' }, 404)).toBe(true);
    expect(isMissingFunction({ message: 'Could not find the function public.whoami without parameters in the schema cache' }, 404)).toBe(true);
    expect(isMissingFunction({ code: 'BK001', message: 'Only 0 available' }, 400)).toBe(false);
  });

  it('holds add_job_labor and later changes to the same job, sends the rest, lets pulls through, then sends all in order after the update', async () => {
    await add('add_job_labor', { id: 'w1', serviceId: 'sv1', qty: 1 }); // 1
    await add('record_sale', { sale: { id: 's1' }, movements: [] }); // 2: other things carry on
    await add('complete_repair_billing', { sale: { id: 's2', workOrderId: 'w1' }, movements: [] }); // 3: same job, must not go before 1
    await add('toggle_timer', { id: 'w2' }); // 4
    let updated = false;
    const sent: string[] = [];
    const c: RpcClient = {
      rpc: async (fn, args) => {
        if (fn === 'add_job_labor' && !updated) return NO_FN(fn);
        sent.push(`${fn}:${String(args.p_id ?? (args.p_sale as { id?: string })?.id)}`);
        return OK;
      },
    };
    const first = await pushOutbox(c);
    expect(first).toMatchObject({ pushed: 2, failed: 0, stopped: false, waiting: 2 });
    expect(sent).toEqual(['record_sale:s1', 'toggle_timer:w2']);
    let rows = await rowsOf();
    expect(rows.map((r) => [r.syncedAt === null, r.error ?? null, r.waiting ?? null])).toEqual([
      [true, null, CLOUD_UPDATE_NEEDED],
      [false, null, null],
      [true, null, 'Waits for an earlier change that needs the shop cloud update'],
      [false, null, null],
    ]);
    const st = await syncStatus();
    expect(st).toMatchObject({ failed: 0, pending: 2, waitingUpdate: 2 });

    // Pulls are not blocked by held rows, but the held job and sale are not overwritten on this device.
    await db.workOrders.put({ id: 'w1', jobNo: 'J-LOCAL' } as never);
    await db.products.put({ id: 'p1', name: 'Old' } as never);
    const p = pullClient((t) => ({
      data: t === 'work_orders' ? [{ id: 'w1', job_no: 'J-CLOUD', deposit: 0, updated_at: now(), work_order_items: [] }]
        : t === 'products' ? [{ id: 'p1', name: 'New', cost: 1, price: 2, images: [], updated_at: now() }] : [],
      error: null, status: 200,
    }));
    const pulled = await pullAll(p.client as never, undefined, null);
    expect(pulled.skipped).toBeUndefined();
    expect(pulled.error).toBeUndefined();
    expect((await db.products.get('p1'))!.name).toBe('New');
    expect((await db.workOrders.get('w1'))!.jobNo).toBe('J-LOCAL');

    // Still the old cloud: tried again, still waiting, nothing parked, nothing sent twice.
    expect(await pushOutbox(c)).toMatchObject({ pushed: 0, failed: 0, waiting: 2 });
    expect(sent.length).toBe(2);

    // Owner runs schema.sql: both go, labour first.
    updated = true;
    expect(await pushOutbox(c)).toMatchObject({ pushed: 2, failed: 0, waiting: 0 });
    expect(sent.slice(2)).toEqual(['add_job_labor:w1', 'complete_repair_billing:s2']);
    rows = await rowsOf();
    expect(rows.every((r) => r.syncedAt && !r.error && !r.waiting)).toBe(true);
    expect((await syncStatus()).waitingUpdate).toBe(0);
  });

  it('a held row that the updated cloud then refuses is parked as usual', async () => {
    await add('add_job_labor', { id: 'w1', serviceId: 'sv1', qty: 1 });
    let updated = false;
    const c: RpcClient = { rpc: async (fn) => (!updated ? NO_FN(fn) : { data: null, error: { code: 'BK005', message: 'Job not found' }, status: 400 }) };
    await pushOutbox(c);
    updated = true;
    expect(await pushOutbox(c)).toMatchObject({ failed: 1, waiting: 0 });
    const [r] = await rowsOf();
    expect(r.error).toBe('Job not found');
    expect(r.waiting ?? null).toBeNull();
  });
});

describe('setup and join screens on the old cloud', () => {
  const answers: Record<string, Resp> = {};
  const fakeSupabase = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@b.c' } } } }),
      signOut: async () => ({ error: null }),
    },
    rpc: async (fn: string) => answers[fn] ?? NO_FN(fn),
  };
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdefghijklmnop.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_dummy');
    vi.doMock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('@supabase/supabase-js');
  });

  it('join codes, device codes, first upload and whoami give a plain answer instead of a PostgREST error', async () => {
    vi.resetModules();
    const s = await import('./sync');
    expect(await s.createJoinCode('s1')).toEqual({ error: s.CLOUD_UPDATE_NEEDED });
    const j = await s.redeemJoinCode('ABCD-EFGH');
    expect(j.ok).toBe(false);
    expect(j.error).toContain('needs its update first');
    expect(await s.claimDeviceCode('PH1')).toBeNull();
    expect(await s.uploadLocalSnapshot('o', 'ABCDEFGHJKMNPQRS', 'idem')).toEqual({ error: s.CLOUD_UPDATE_NEEDED, transient: false });
    expect(await s.whoamiNow()).toBeNull();
    expect(s.cloudLacksWhoami()).toBe(true); // the join wizard then downloads as before instead of asking for a code
  });
});
