// Sync for voids, refunds, deposit refunds and Needs review (schema.sql v5), and how they behave on an older cloud.
import { beforeEach, describe, expect, it } from 'vitest';
import { db, useTestDb, type OutboxRow } from './db';
import { PULL_TABLES, isMissingTable, pullAll, pushOutbox, toRpc, touchedRows, CLOUD_UPDATE_NEEDED, type RpcClient } from './sync';

type Resp = { data: unknown; error: { message: string; code?: string } | null; status: number };
const NO_FN = (fn: string): Resp => ({ data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` }, status: 404 });
const OK: Resp = { data: { ok: true }, error: null, status: 200 };
const add = (action: string, payload: unknown) => db.outbox.add({ action, payload, createdAt: new Date().toISOString(), syncedAt: null, error: null });
const rowsOf = () => db.outbox.orderBy('id').toArray() as Promise<(OutboxRow & { waiting?: string | null })[]>;

beforeEach(() => {
  useTestDb(`rs-${Math.random()}`);
  localStorage.clear();
});

describe('outbox to RPC', () => {
  it('void_sale carries the ids of the movements and cash book rows, the owner PIN and the time of the void', () => {
    const c = toRpc('void_sale', {
      saleId: 's1', workOrderId: null, reason: 'Twice', jobStatus: null, voidedAt: '2026-11-30T01:00:00.000Z',
      movements: [{ id: 'm1' }], entries: [{ id: 'e1', accountId: 'cash', amount: 100 }], ownerPin: '1234',
    }, 'k1', '2026-11-30T02:00:00.000Z')!;
    expect(c).toEqual({
      fn: 'void_sale',
      args: {
        p_idem: 'k1', p_sale_id: 's1', p_reason: 'Twice', p_job_status: null, p_movements: [{ id: 'm1' }],
        p_entries: [{ id: 'e1', accountId: 'cash', amount: 100 }], p_owner_pin: '1234', p_client_at: '2026-11-30T01:00:00.000Z',
      },
    });
  });

  it('refund_sale, refund_deposit and mark_sale_reviewed', () => {
    const refund = { id: 'r1', saleId: 's1', createdAt: '2026-11-30T03:00:00.000Z', lines: [{ lineIndex: 0, qty: 1 }] };
    expect(toRpc('refund_sale', { refund, movements: [], entry: { id: 'e2' } }, 'k2', 'x')).toEqual({
      fn: 'refund_sale', args: { p_idem: 'k2', p_refund: refund, p_movements: [], p_entry_id: 'e2', p_client_at: refund.createdAt },
    });
    expect(toRpc('refund_sale', { refund, movements: [], entry: null }, 'k2', 'x')!.args.p_entry_id).toBeNull();
    const entry = { id: 'e3', accountId: 'cash', amount: 500, date: '2026-11-30T04:00:00.000Z' };
    expect(toRpc('refund_deposit', { jobId: 'w1', entry }, 'k3', 'x')).toEqual({
      fn: 'refund_deposit', args: { p_idem: 'k3', p_job_id: 'w1', p_entry: entry, p_client_at: entry.date },
    });
    expect(toRpc('mark_sale_reviewed', { id: 's1', reviewedAt: '2026-11-30T05:00:00.000Z' }, 'k4', 'x')).toEqual({
      fn: 'mark_sale_reviewed', args: { p_idem: 'k4', p_sale_id: 's1', p_client_at: '2026-11-30T05:00:00.000Z' },
    });
  });

  it('each change names the rows it is about, so a pull never overwrites one that is held or refused', () => {
    expect(touchedRows('void_sale', { saleId: 's1', workOrderId: 'w1', entries: [{ id: 'e1' }] })).toEqual([['sales', 's1'], ['workOrders', 'w1'], ['cashEntries', 'e1']]);
    expect(touchedRows('refund_sale', { refund: { id: 'r1', saleId: 's1' }, entry: { id: 'e2' } })).toEqual([['refunds', 'r1'], ['sales', 's1'], ['cashEntries', 'e2']]);
    expect(touchedRows('refund_deposit', { jobId: 'w1', entry: { id: 'e3' } })).toEqual([['workOrders', 'w1'], ['cashEntries', 'e3']]);
    expect(touchedRows('mark_sale_reviewed', { id: 's1' })).toEqual([['sales', 's1']]);
  });
});

describe('the owner PIN on a cashier void', () => {
  it('is sent once and then wiped from the queue; a refused one keeps it until the owner types it again', async () => {
    await add('void_sale', { saleId: 's1', reason: 'x', ownerPin: '4821' });
    await add('void_sale', { saleId: 's2', reason: 'x', ownerPin: '0000' });
    const sent: unknown[] = [];
    const c: RpcClient = {
      rpc: async (_fn, args) => {
        sent.push(args.p_owner_pin);
        return args.p_sale_id === 's2' ? { data: null, error: { code: 'BK012', message: 'The owner PIN is missing or not right' }, status: 400 } : OK;
      },
    };
    expect(await pushOutbox(c)).toMatchObject({ pushed: 1, failed: 1 });
    expect(sent).toEqual(['4821', '0000']);
    const [ok, refused] = await rowsOf();
    expect((ok.payload as { ownerPin: unknown }).ownerPin).toBeNull();
    expect(refused.error).toMatch(/owner PIN/);
  });
});

describe('an older cloud (v4) without the v5 functions and the refunds table', () => {
  it('a void waits for the update, later changes to the same sale wait behind it, the rest go, then all go in order', async () => {
    await add('record_sale', { sale: { id: 's1' }, movements: [] });
    await add('void_sale', { saleId: 's1', reason: 'x', entries: [{ id: 'e1' }] });
    await add('refund_sale', { refund: { id: 'r9', saleId: 's1' }, entry: { id: 'e9' } });
    await add('open_shift', { id: 'sh1' });
    const calls: string[] = [];
    let updated = false;
    const c: RpcClient = {
      rpc: async (fn) => {
        calls.push(fn);
        if (!updated && ['void_sale', 'refund_sale', 'refund_deposit', 'mark_sale_reviewed'].includes(fn)) return NO_FN(fn);
        return OK;
      },
    };
    const r1 = await pushOutbox(c);
    expect(r1).toMatchObject({ pushed: 2, failed: 0, waiting: 2, stopped: false });
    expect(calls).toEqual(['record_sale', 'void_sale', 'open_shift']); // the refund is held behind the void, never sent
    const rows = await rowsOf();
    expect(rows.map((r) => [r.action, !!r.syncedAt, r.error, r.waiting ?? null])).toEqual([
      ['record_sale', true, null, null],
      ['void_sale', false, null, CLOUD_UPDATE_NEEDED],
      ['refund_sale', false, null, expect.stringMatching(/earlier change/)],
      ['open_shift', true, null, null],
    ]);
    updated = true;
    calls.length = 0;
    const r2 = await pushOutbox(c);
    expect(r2).toMatchObject({ pushed: 2, waiting: 0 });
    expect(calls).toEqual(['void_sale', 'refund_sale']);
  });

  it('pulls carry on when the refunds table is missing, and sales bring their void and review fields', async () => {
    const asked: string[] = [];
    const client = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
      from: (t: string) => ({
        select: () => ({
          gte: () => ({ order: () => ({ order: () => ({ range: async () => {
            asked.push(t);
            if (t === 'refunds') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.refunds' in the schema cache" }, status: 404 };
            if (t === 'sales') {
              return {
                data: [{
                  id: 's1', receipt_no: 'R-1', subtotal: '100', discount: '0', total: '100', change: '0', voided: true, voided_at: '2026-11-30 09:00:00+08',
                  void_reason: 'Twice', review_stock: true, review_note: 'stock of chain went below zero', reviewed_at: null, created_at: '2026-11-30 08:00:00+08',
                  updated_at: '2026-11-30T01:00:00Z', sale_items: [], payments: [],
                }],
                error: null, status: 200,
              };
            }
            return { data: [], error: null, status: 200 };
          } }) }) }),
        }),
      }),
    };
    const res = await pullAll(client as never, undefined, null);
    expect(res.error).toBeUndefined();
    expect(asked).toContain('refunds');
    expect(asked.indexOf('refunds')).toBe(PULL_TABLES.length - 1);
    const s = (await db.sales.get('s1'))!;
    expect(s).toMatchObject({ voided: true, voidedAt: '2026-11-30T01:00:00.000Z', voidReason: 'Twice', reviewStock: true, reviewNote: 'stock of chain went below zero', reviewedAt: null });
  });

  it('knows the missing-table answers of PostgREST and Postgres', () => {
    expect(isMissingTable({ code: 'PGRST205', message: '' })).toBe(true);
    expect(isMissingTable({ code: '42P01', message: 'relation "public.refunds" does not exist' })).toBe(true);
    expect(isMissingTable({ code: '42501', message: 'permission denied' }, 403)).toBe(false);
  });

  it('a refund row from the cloud maps to the local refund', () => {
    const t = PULL_TABLES.find((x) => x.remote === 'refunds')!;
    expect(t.fromRow({
      id: 'r1', refund_no: 'RF-000001', sale_id: 's1', receipt_no: 'R-1', lines: [{ lineIndex: 0, qty: 1, kind: 'part' }], amount: '5000', account_id: 'cash',
      reason: 'Wrong size', restock: true, labor: null, customer_id: null, staff_id: 'st', shift_id: null, created_at: '2026-11-30 10:00:00+08', updated_at: 'x',
    })).toEqual({
      id: 'r1', refundNo: 'RF-000001', saleId: 's1', receiptNo: 'R-1', lines: [{ lineIndex: 0, qty: 1, kind: 'part' }], amount: 5000, accountId: 'cash',
      reason: 'Wrong size', restock: true, labor: null, customerId: null, staffId: 'st', shiftId: null, createdAt: '2026-11-30T02:00:00.000Z',
    });
  });
});
