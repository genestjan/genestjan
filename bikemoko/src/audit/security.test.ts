// Regression tests for the second security audit (client side). The matching server tests are supabase/tests/*.sql.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { db, useTestDb } from '@/data/db';
import {
  applyRows, deviceLogin, isTransientError, PULL_TABLES, pullAll, pushOutbox, retryFailed, saveDeviceLogin, signOut, STAFF_COLUMNS, touchedRows,
  type RpcClient,
} from '@/data/sync';
import { deviceModeFor } from '@/app/session';
import { PERMISSIONS, can } from '@/app/permissions';
import { NEXT_STATUS } from '@/domain/jobs';
import { commitOwnerSetup, rollbackSetup, snapshotBefore, type OwnerSetup } from '@/screens/setup/commit';
import { needsSetup, readSetupPending, writeSetupPending } from '@/screens/setup/helpers';
import { getDevicePrefix, setDevicePrefix } from '@/domain/util';
import { cleanJoinCode } from '@/app/JoinCode';
import { countdown } from '@/screens/settings/LinkPhone';

type Resp = { data: unknown; error: { message: string; code?: string } | null; status: number };
const fake = (answer: (fn: string, args: Record<string, unknown>) => Resp) => {
  const calls: string[] = [];
  const c: RpcClient = {
    rpc: async (fn, args) => {
      calls.push(`${fn}:${String(args.p_id ?? (args.p_sale as { id?: string })?.id ?? '')}`);
      return answer(fn, args);
    },
  };
  return { c, calls };
};
const add = (action: string, payload: unknown) => db.outbox.add({ action, payload, createdAt: new Date().toISOString(), syncedAt: null, error: null });
const table = (remote: string) => PULL_TABLES.find((t) => t.remote === remote)!;

/** A fake Supabase client for pulls: answers each table with `rows(table, since)`, records what it was asked. */
function pullClient(user: string, rows: (t: string, since: string) => Record<string, unknown>[], rpc?: RpcClient['rpc']) {
  const asked: { table: string; cols: string; since: string }[] = [];
  return {
    asked,
    client: {
      auth: { getSession: async () => ({ data: { session: { user: { id: user } } } }) },
      rpc,
      from: (t: string) => ({
        select: (cols: string) => ({
          gte: (_c: string, since: string) => ({
            order: () => ({
              order: () => ({
                range: async () => {
                  asked.push({ table: t, cols, since });
                  return { data: rows(t, since), error: null, status: 200 };
                },
              }),
            }),
          }),
        }),
      }),
    },
  };
}

beforeEach(() => {
  useTestDb(`sec-${Math.random()}`);
  localStorage.clear();
});

describe('H3: which errors stop the queue and which park the row', () => {
  it('P1: a job moved to another mechanic (BK021) parks that press; the sale behind it is still sent', async () => {
    await add('toggle_timer', { id: 'w1' });
    await add('record_sale', { sale: { id: 's2' }, movements: [] });
    const { c, calls } = fake((fn) => fn === 'toggle_timer'
      ? { data: null, error: { message: 'That job is assigned to another mechanic', code: 'BK021' }, status: 400 }
      : { data: { ok: true }, error: null, status: 200 });
    expect(await pushOutbox(c)).toMatchObject({ pushed: 1, failed: 1, stopped: false });
    expect(calls).toEqual(['toggle_timer:w1', 'record_sale:s2']);
  });

  it('P4: a timer press for a job the cloud lacks comes back as an error and is parked, not marked sent', async () => {
    await add('toggle_timer', { id: 'w_later' });
    const { c } = fake(() => ({ data: null, error: { message: 'Job not found', code: 'BK005' }, status: 400 }));
    expect(await pushOutbox(c)).toMatchObject({ pushed: 0, failed: 1 });
    const [row] = await db.outbox.toArray();
    expect(row.syncedAt).toBeNull();
    expect(row.error).toBe('Job not found');
  });

  it('P5: the classification table from the audit', () => {
    const cases: [string, number, string, boolean][] = [
      ['BK021', 400, 'That job is assigned to another mechanic', false],
      ['BK020', 400, 'This login is not linked to an active staff member', true],
      ['42501', 403, 'Your role (cashier) cannot do this', false],
      ['57014', 500, 'canceling statement due to statement timeout', true],
      ['BK001', 400, 'Only 0 available in store', false],
      ['23505', 409, 'duplicate key value violates unique constraint', false],
      ['PGRST202', 404, 'Could not find the function public.add_bill', false],
      ['', 502, 'Bad gateway', true],
      ['22P02', 500, 'invalid input syntax', false],
    ];
    for (const [code, status, message, retry] of cases) expect([code, isTransientError({ message, code }, status)]).toEqual([code, retry]);
  });
});

describe('M2: a parked change is not overwritten by the next pull', () => {
  it('P3: the screen keeps what was typed, and retry re-sends it', async () => {
    await db.customers.put({ id: 'c1', name: 'Juan (edited here)', phone: '0917' } as never);
    await add('upsert_customer', { id: 'c1', name: 'Juan (edited here)' });
    await pushOutbox(fake(() => ({ data: null, error: { message: 'Your role (warehouse) cannot do this', code: '42501' }, status: 403 })).c);
    await applyRows(table('customers'), [
      { id: 'c1', name: 'Juan Dela Cruz (from counter)', phone: '0917', updated_at: new Date().toISOString() },
      { id: 'c2', name: 'Someone else', phone: '', updated_at: new Date().toISOString() },
    ]);
    expect((await db.customers.get('c1'))!.name).toBe('Juan (edited here)');
    expect((await db.customers.get('c2'))!.name).toBe('Someone else');
    await retryFailed();
    expect((await db.outbox.toArray())[0]).toMatchObject({ error: null, payload: { name: 'Juan (edited here)' } });
  });

  it('knows which local rows each kind of outbox row is about', () => {
    expect(touchedRows('record_sale', { sale: { id: 's1' } })).toEqual([['sales', 's1']]);
    expect(touchedRows('complete_repair_billing', { sale: { id: 's1', workOrderId: 'w1' } })).toEqual([['sales', 's1'], ['workOrders', 'w1']]);
    expect(touchedRows('toggle_timer', { id: 'w1' })).toEqual([['workOrders', 'w1']]);
    expect(touchedRows('upsert_bike', { id: 'b1' })).toEqual([['bikes', 'b1']]);
    expect(touchedRows('approve_estimate_to_job', { wo: { id: 'w1', estimateId: 'e1' } })).toEqual([['workOrders', 'w1'], ['estimates', 'e1']]);
  });
});

describe('M5: pull bookmarks per login, sign out wipes the device', () => {
  it('P6: a second login starts from the beginning instead of the first login\'s bookmark', async () => {
    const at = '2026-10-31T23:59:59.000Z';
    const rows = (t: string) => (t === 'work_orders' ? [{ id: 'w1', job_no: 'J-1', status: 'scheduled', deposit: 0, updated_at: at, work_order_items: [] }] : []);
    const a = pullClient('user-mechanic', rows);
    await pullAll(a.client as never, undefined, null);
    const b = pullClient('user-owner', rows);
    await pullAll(b.client as never, undefined, null);
    const since = (x: typeof a) => x.asked.find((q) => q.table === 'work_orders')!.since;
    expect(since(b)).toBe('1970-01-01T00:00:00.000Z');
    const again = pullClient('user-mechanic', rows);
    await pullAll(again.client as never, undefined, null);
    expect(since(again)).not.toBe('1970-01-01T00:00:00.000Z');
  });

  it('sign out refuses while changes have not reached the cloud, and wipes everything when they have', async () => {
    await db.products.put({ id: 'p1', sku: 'A', name: 'A' } as never);
    await db.counters.put({ id: 'sync:pull:u1:products', n: 5 });
    await add('upsert_customer', { id: 'c1' });
    localStorage.setItem('bm.staff', 's1');
    saveDeviceLogin({ userId: 'u1', staffId: 's1', role: 'cashier' });
    setDevicePrefix('PH1');
    expect(await signOut()).toMatch(/1 change has not reached the cloud/);
    expect(await db.products.count()).toBe(1);
    await db.outbox.clear();
    expect(await signOut()).toBeNull();
    expect(await db.products.count()).toBe(0);
    expect(await db.counters.count()).toBe(0);
    expect(localStorage.getItem('bm.staff')).toBeNull();
    expect(deviceLogin()).toBeNull();
    expect(getDevicePrefix()).toBe('');
  });
});

describe('C2: PINs reach only the owner\'s devices', () => {
  const staffRows = () => [{ id: 's1', name: 'Cathy', role: 'cashier', skills: [], daily_capacity_mins: 0, color: '#fff', active: true, labor_share_pct: 65, updated_at: new Date().toISOString() }];

  it('the staff pull never asks for pin or user_id', () => {
    expect(table('staff').select).toBe(STAFF_COLUMNS);
    expect(STAFF_COLUMNS.split(',')).not.toContain('pin');
    expect(STAFF_COLUMNS.split(',')).not.toContain('user_id');
  });

  it('a staff phone ends up with no PINs at all, even ones it had before', async () => {
    await db.staff.put({ id: 's1', name: 'Cathy', role: 'cashier', pin: '5930' } as never);
    const p = pullClient('u-cash', (t) => (t === 'staff' ? staffRows() : []));
    await pullAll(p.client as never, undefined, { userId: 'u-cash', staffId: 's1', role: 'cashier' });
    expect((await db.staff.get('s1'))!.pin).toBe('');
  });

  it('the owner device gets PINs from owner_staff_secrets', async () => {
    const rpc: RpcClient['rpc'] = async (fn) => (fn === 'owner_staff_secrets'
      ? { data: [{ id: 's1', pin: '5930', linked: false }], error: null, status: 200 }
      : { data: null, error: { message: 'no' }, status: 400 });
    const p = pullClient('u-owner', (t) => (t === 'staff' ? staffRows() : []), rpc);
    await pullAll(p.client as never, undefined, { userId: 'u-owner', staffId: 'o', role: 'owner' });
    expect((await db.staff.get('s1'))!.pin).toBe('5930');
  });

  it('owner device: PINs are refreshed on every pull, even when no staff row changed (right after the cloud upgrade)', async () => {
    await db.staff.put({ id: 's1', name: 'Cathy', role: 'cashier', pin: '' } as never);
    const rpc: RpcClient['rpc'] = async (fn) => (fn === 'owner_staff_secrets'
      ? { data: [{ id: 's1', pin: '5930', linked: false }], error: null, status: 200 }
      : { data: null, error: { message: 'no' }, status: 400 });
    const p = pullClient('u-owner', () => [], rpc);
    await pullAll(p.client as never, undefined, { userId: 'u-owner', staffId: 'o', role: 'owner' });
    expect((await db.staff.get('s1'))!.pin).toBe('5930');
  });

  it('unknown login (cloud not upgraded yet): PINs are left alone; a known staff phone drops old PINs even with no new rows', async () => {
    await db.staff.put({ id: 's1', name: 'Cathy', role: 'cashier', pin: '5930' } as never);
    await pullAll(pullClient('u1', (t) => (t === 'staff' ? staffRows() : [])).client as never, undefined, null);
    expect((await db.staff.get('s1'))!.pin).toBe('5930');
    await pullAll(pullClient('u1', () => []).client as never, undefined, { userId: 'u1', staffId: 's1', role: 'cashier' });
    expect((await db.staff.get('s1'))!.pin).toBe('');
  });

  it('device lock: owner login or no cloud = full switcher; staff login = that person only; unlinked = nobody', () => {
    expect(deviceModeFor(false, { userId: 'u', staffId: 's1', role: 'cashier' })).toEqual({ mode: 'open', staffId: null });
    expect(deviceModeFor(true, null)).toEqual({ mode: 'open', staffId: null });
    expect(deviceModeFor(true, { userId: 'u', staffId: 'o', role: 'owner' })).toEqual({ mode: 'open', staffId: null });
    expect(deviceModeFor(true, { userId: 'u', staffId: 's1', role: 'cashier' })).toEqual({ mode: 'person', staffId: 's1' });
    expect(deviceModeFor(true, { userId: 'u', staffId: null, role: null })).toEqual({ mode: 'unlinked', staffId: null });
  });

  it('join codes are cleaned while typing: upper case, no 0 O 1 I L, six at most', () => {
    expect(cleanJoinCode('ab c-d2 9xyz')).toBe('ABCD29');
    expect(cleanJoinCode('o0i1l')).toBe('');
  });

  it('the owner sees a countdown that runs out after 30 minutes', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');
    expect(countdown('2026-11-30T10:30:00Z', now)).toBe('30:00');
    expect(countdown('2026-11-30T10:00:59Z', now)).toBe('0:59');
    expect(countdown('2026-11-30T10:00:00Z', now)).toBeNull();
  });
});

describe('M7: the setup wizard survives a crash and undoes itself correctly', () => {
  const setup: OwnerSetup = {
    ownerId: 'o1', ownerName: 'Rogel', ownerPin: '4821', shopName: 'Bikemoko', address: 'GenSan', phone: '', device: 'PC1',
    team: [{ id: 't1', name: 'Cathy', role: 'cashier', pin: '5930', laborSharePct: 65, dailyCapacityMins: 0 }],
  };

  it('W1: closed after the local write but before the cloud answered: the wizard comes back with the same request id', async () => {
    writeSetupPending({ idem: 'k-1', ownerId: 'o1', written: null, ...(await snapshotBefore()) });
    const written = await commitOwnerSetup(setup, false);
    writeSetupPending({ ...readSetupPending()!, written });
    // app restarts
    expect(await needsSetup()).toBe(true);
    expect(readSetupPending()).toMatchObject({ idem: 'k-1', ownerId: 'o1', written });
  });

  it('W2: undo after a refused upload puts back the shop profile and device code that were there before', async () => {
    await db.settings.put({ id: 'shop', shopName: 'Settings that were here before the wizard' } as never);
    setDevicePrefix('OLD1');
    const before = await snapshotBefore();
    const w = await commitOwnerSetup(setup, false);
    expect(getDevicePrefix()).toBe('PC1');
    await rollbackSetup(w, before);
    expect((await db.settings.get('shop'))?.shopName).toBe('Settings that were here before the wizard');
    expect(getDevicePrefix()).toBe('OLD1');
    expect(await db.staff.count()).toBe(0);
  });
});

describe('H2 + M4: the app offers only what the cloud allows', () => {
  const schema = readFileSync(resolve(__dirname, '../../supabase/schema.sql'), 'utf8');
  /** Roles in the LAST definition of public.<fn> (later versions replace earlier ones). */
  const rolesOf = (fn: string, tableName?: string): string[] => {
    const defs = [...schema.matchAll(new RegExp(`create or replace function public\\.${fn}\\(([\\s\\S]*?)\\nend \\$\\$;`, 'g'))];
    expect(defs.length).toBeGreaterThan(0);
    const body = defs[defs.length - 1][1];
    const m = tableName
      ? new RegExp(`when p_table in \\([^)]*'${tableName}'[^)]*\\) then array\\[([^\\]]*)\\]`).exec(body)
      : /require_role\(array\[([^\]]*)\]\)/.exec(body);
    expect(m, `${fn} role list`).not.toBeNull();
    return m![1].split(',').map((x) => x.trim().replace(/'/g, '')).sort();
  };

  it.each(Object.entries(PERMISSIONS))('%s matches what the cloud checks', (_action, p) => {
    expect([...p.roles].sort()).toEqual(rolesOf(p.rpc, p.table));
  });

  it('cashiers and mechanics cannot edit products, count or move stock', () => {
    for (const r of ['cashier', 'mechanic', 'advisor'] as const) {
      expect(can(r, 'product.edit')).toBe(false);
      expect(can(r, 'stock.count')).toBe(false);
      expect(can(r, 'stock.transfer')).toBe(false);
    }
    expect(can('warehouse', 'stock.transfer')).toBe(true);
    expect(can('none', 'sale.record')).toBe(false);
  });

  it('M4: no status change completes a job; only billing does', () => {
    for (const next of Object.values(NEXT_STATUS)) expect(next).not.toContain('completed');
  });
});
