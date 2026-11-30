/// <reference types="vite/client" />
// Cloud sync (Supabase). A complete no-op unless VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time.
//
// Each cycle: push unsynced `db.outbox` rows in order to the matching RPC in supabase/schema.sql, then pull every table
// changed since the last pull (updated_at) into Dexie. Realtime on stock_levels and work_orders makes other devices
// update within a second or two.
//
// Wire it in with one line in src/app/App.tsx (or main.tsx):   import { startSync } from '@/data/sync'; startSync();
import { db } from './db';
import type { OutboxRow } from './db';
import type { Role } from '@/domain/types';
import { DEVICE_KEY } from '@/domain/util';

// ---------------------------------------------------------------------------------------------------------------
// Outbox action -> RPC mapping (pure, unit tested)

export interface RpcCall {
  fn: string;
  args: Record<string, unknown>;
}

type Payload = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Catalogue actions that become a generic upsert_row call, with the cloud table they write. */
const UPSERT_TABLE: Record<string, string> = {
  upsert_customer: 'customers',
  save_customer: 'customers',
  upsert_bike: 'customer_bikes',
  save_bike: 'customer_bikes',
  update_settings: 'settings',
  upsert_staff: 'staff',
  upsert_service: 'services',
  create_supplier: 'suppliers',
  update_supplier: 'suppliers',
  save_supplier_product: 'supplier_products',
  update_product: 'products',
};

/**
 * Turn one outbox row into the RPC call that replays it on the server.
 * `idem` is the row's stable client-generated uuid; `clientAt` is when the action happened on the device.
 * Returns null for an action this build does not know.
 */
export function toRpc(action: string, payload: unknown, idem: string, clientAt: string): RpcCall | null {
  const p = (payload ?? {}) as Payload;
  const base = { p_idem: idem };
  const table = UPSERT_TABLE[action];
  if (table) return { fn: 'upsert_row', args: { ...base, p_table: table, p_row: p } };
  switch (action) {
    case 'record_sale': {
      const movements: Payload[] = p.movements ?? [];
      return {
        fn: 'record_sale',
        args: { ...base, p_sale: p.sale, p_movements: movements, p_location: movements[0]?.from ?? 'STORE', p_client_at: clientAt },
      };
    }
    case 'transfer_stock':
      return { fn: 'transfer_stock', args: { ...base, p_movements: p.movements ?? [], p_client_at: clientAt } };
    case 'adjust_stock':
      return { fn: 'adjust_stock', args: { ...base, p_movements: p.movements ?? [], p_client_at: clientAt } };
    case 'update_level':
      return { fn: 'update_level', args: { ...base, p_level: p } };
    case 'create_product':
      return { fn: 'create_products', args: { ...base, p_products: [p.product], p_levels: [], p_movements: p.movements ?? [], p_client_at: clientAt } };
    case 'import_products':
      return {
        fn: 'create_products',
        args: { ...base, p_products: p.products ?? [], p_levels: p.levels ?? [], p_movements: p.movements ?? [], p_client_at: clientAt },
      };
    case 'create_po':
      return { fn: 'create_po', args: { ...base, p_po: p } };
    case 'set_po_status':
      return { fn: 'set_po_status', args: { ...base, p_id: p.id, p_status: p.status } };
    case 'receive_po':
      return { fn: 'receive_po', args: { ...base, p_po_id: p.po?.id, p_movements: p.movements ?? [], p_client_at: clientAt } };
    case 'save_estimate':
      return { fn: 'save_estimate', args: { ...base, p_est: p } };
    case 'approve_estimate_to_job':
      return { fn: 'approve_estimate_to_job', args: { ...base, p_wo: p.wo, p_client_at: clientAt } };
    case 'create_job':
      return { fn: 'create_job', args: { ...base, p_wo: p, p_client_at: clientAt } };
    case 'reschedule_job':
      return {
        fn: 'reschedule_job',
        args: { ...base, p_id: p.id, p_mechanic_id: p.mechanicId ?? null, p_bay: p.bay, p_start: p.start, p_end: p.end },
      };
    case 'set_job_status':
      return { fn: 'set_job_status', args: { ...base, p_id: p.id, p_to: p.to, p_client_at: clientAt } };
    case 'toggle_timer':
      return { fn: 'toggle_timer', args: { ...base, p_id: p.id, p_client_at: clientAt } };
    case 'add_job_labor':
      return { fn: 'add_job_labor', args: { ...base, p_id: p.id, p_service_id: p.serviceId, p_qty: p.qty ?? 1 } };
    case 'add_job_part':
      return { fn: 'add_job_part', args: { ...base, p_id: p.id, p_product_id: p.productId, p_qty: p.qty } };
    case 'update_job': {
      const { id, ...patch } = p;
      return { fn: 'update_job', args: { ...base, p_id: id, p_patch: patch } };
    }
    case 'complete_repair_billing':
      return { fn: 'complete_repair_billing', args: { ...base, p_sale: p.sale, p_movements: p.movements ?? [], p_client_at: clientAt } };
    case 'log_notification':
      return { fn: 'log_notification', args: { ...base, p_row: p } };
    case 'open_shift':
      return { fn: 'open_shift', args: { ...base, p_row: p } };
    case 'close_shift':
      return { fn: 'close_shift', args: { ...base, p_id: p.id, p_counted: p.countedCash, p_client_at: clientAt } };
    // Money (owner screens). payBill / payExpense / recordCash / transferCash / payMechanic all arrive as add_cash_entry rows;
    // the server updates the bill or rolls the expense from the entry's refType.
    case 'add_bill':
      return { fn: 'add_bill', args: { ...base, p_bill: p } };
    case 'add_cash_entry':
      return { fn: 'add_cash_entry', args: { ...base, p_entry: p } };
    case 'save_account':
      return { fn: 'save_account', args: { ...base, p_row: p } };
    case 'save_expense':
      return { fn: 'save_expense', args: { ...base, p_row: p } };
    case 'set_job_labor_share':
      return { fn: 'set_job_labor_share', args: { ...base, p_id: p.id, p_pct: p.pct ?? null } };
    case 'delete_supplier_product':
      return { fn: 'delete_row', args: { ...base, p_table: 'supplier_products', p_id: p.id } };
    // v5: voids, refunds, deposit refunds and Needs review. The cloud writes the movements and cash book rows itself,
    // using the ids sent here, so the next pull brings back the same rows instead of copies.
    case 'void_sale':
      return {
        fn: 'void_sale',
        args: {
          ...base, p_sale_id: p.saleId, p_reason: p.reason ?? '', p_job_status: p.jobStatus ?? null, p_movements: p.movements ?? [],
          p_entries: p.entries ?? [], p_owner_pin: p.ownerPin ?? null, p_client_at: p.voidedAt ?? clientAt,
        },
      };
    case 'refund_sale':
      return {
        fn: 'refund_sale',
        args: { ...base, p_refund: p.refund, p_movements: p.movements ?? [], p_entry_id: p.entry?.id ?? null, p_client_at: p.refund?.createdAt ?? clientAt },
      };
    case 'refund_deposit':
      return { fn: 'refund_deposit', args: { ...base, p_job_id: p.jobId, p_entry: p.entry, p_client_at: p.entry?.date ?? clientAt } };
    case 'mark_sale_reviewed':
      return { fn: 'mark_sale_reviewed', args: { ...base, p_sale_id: p.id, p_client_at: p.reviewedAt ?? clientAt } };
    default:
      return null;
  }
}

/** SQLSTATE codes (5 characters) that are a passing database state, not a real refusal: retry them. */
const RETRY_SQLSTATE = new Set([
  '40001', // serialization failure
  '40P01', // deadlock
  '57014', // statement timeout
  '57P01', '57P02', '57P03', // server shutting down / starting
  '53300', // too many connections
  '08000', '08003', '08006', '08001', '08004', // connection problems
]);
/** The server says this login is not linked to an active staff member (yet). Wait, never give up on the queue. */
export const NOT_LINKED = 'BK020';
const isSqlState = (code: string | undefined) => !!code && /^[0-9A-Z]{5}$/.test(code);

/**
 * Should this row stay in the queue (stop now, try again later, order kept)? Only for:
 *  - the network (status 0), 401 (login expired), 408, 429, and JWT errors (PGRST3xx)
 *  - 5xx answers that carry no SQLSTATE (the gateway or PostgREST itself, not the database)
 *  - a short list of passing database states (deadlock, timeout, restart) and BK020 (login not linked yet)
 * Everything else is a real answer from the database and parks the row so the rest of the queue goes on.
 */
export function isTransientError(error: { message?: string; code?: string } | null, status = 0): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  if (code === NOT_LINKED || RETRY_SQLSTATE.has(code) || /^PGRST3\d\d$/.test(code)) return true;
  if (status === 0 || status === 401 || status === 408 || status === 429) return true;
  if (status >= 500 && !isSqlState(code)) return true;
  return false;
}

/** Message shown when there is no signed-in session. */
export const SIGN_IN_NEEDED = 'Sign in to sync';

/**
 * PostgREST found no function with that name and those argument names: the cloud schema is older than this app
 * (for example add_job_labor, whoami or the join codes before schema.sql was run again). Not the person's fault and
 * not fixed by pressing Retry, so a change that hits it waits (see pushOutbox) and goes by itself after the update.
 */
export function isMissingFunction(error: { message?: string; code?: string } | null, status = 0): boolean {
  if (!error) return false;
  return error.code === 'PGRST202' || (status === 404 && /could not find the function/i.test(error.message ?? ''));
}

/** A select asked for a column the cloud does not have yet (older schema). */
export function isMissingColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204' || /column .* does not exist/i.test(error.message ?? '');
}

/** A pull asked for a table the cloud does not have yet (older schema, e.g. refunds before v5). */
export function isMissingTable(error: { message?: string; code?: string } | null, status = 0): boolean {
  if (!error) return false;
  return error.code === 'PGRST205' || error.code === '42P01' || (status === 404 && /could not find the table|relation .* does not exist/i.test(error.message ?? ''));
}

/** Shown when the cloud is missing something this version of the app needs. */
export const CLOUD_UPDATE_NEEDED = 'The shop cloud needs its update first. Run the new schema.sql in the Supabase SQL editor, then try again';
const WAITS_FOR_EARLIER = 'Waits for an earlier change that needs the shop cloud update';

// ---------------------------------------------------------------------------------------------------------------
// Push

/** The slice of the Supabase client the push loop needs. Lets tests pass a fake. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null; status: number }>;
  /** When present (the real Supabase client), nothing is sent unless it reports a signed-in session. */
  auth?: { getSession(): PromiseLike<{ data: { session: unknown } }> };
}

const hasSession = async (c: { auth?: { getSession(): PromiseLike<{ data: { session: unknown } }> } }) => {
  if (!c.auth) return true;
  try {
    return !!(await c.auth.getSession()).data.session;
  } catch {
    return false;
  }
};

/** `waiting`: set while the cloud is too old for this change (or an earlier change to the same thing). Not a failure. */
type StampedRow = OutboxRow & { idem?: string; waiting?: string | null };
const isWaiting = (r: OutboxRow) => !!(r as StampedRow).waiting;

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

/** Every outbox row gets one uuid, saved before the first send and reused on every retry, so the server can drop duplicates. */
async function stampIdem(row: StampedRow): Promise<string> {
  if (row.idem) return row.idem;
  const idem = newId();
  await db.outbox.update(row.id!, { idem } as Partial<OutboxRow>);
  row.idem = idem;
  return idem;
}

export const pendingRows = () => db.outbox.filter((r) => r.syncedAt === null && !r.error).sortBy('id');

export interface PushResult {
  pushed: number;
  failed: number;
  /** true when the loop stopped early because the network or login is down */
  stopped: boolean;
  /** rows held back until the cloud schema is updated (they stay in the queue and are tried again every cycle) */
  waiting: number;
  error?: string;
}

/**
 * Send unsynced rows oldest first. Stops on a transient error (order is kept); a rejected row is parked with its error and the rest continue.
 * A row whose RPC the cloud does not have yet (older schema) is held as `waiting`, and so is every later row about the same
 * job, sale, product ... so nothing is applied out of order. Other rows carry on, and pulls are not blocked by held rows.
 * Held rows are tried again first thing on every cycle and go through by themselves once the cloud is updated.
 */
export async function pushOutbox(client: RpcClient): Promise<PushResult> {
  const result: PushResult = { pushed: 0, failed: 0, stopped: false, waiting: 0 };
  if (!(await hasSession(client))) return { ...result, stopped: true, error: SIGN_IN_NEEDED };
  const held = new Set<string>();
  const hold = async (row: StampedRow, keys: string[], why: string) => {
    for (const k of keys) held.add(k);
    if (row.waiting !== why) await db.outbox.update(row.id!, { waiting: why } as Partial<OutboxRow>);
    result.waiting++;
  };
  for (const row of (await pendingRows()) as StampedRow[]) {
    const keys = touchedRows(row.action, row.payload).map(([t, id]) => `${t}:${id}`);
    if (keys.some((k) => held.has(k))) {
      await hold(row, keys, WAITS_FOR_EARLIER);
      continue;
    }
    const idem = await stampIdem(row);
    const call = toRpc(row.action, row.payload, idem, row.createdAt);
    if (!call) {
      await db.outbox.update(row.id!, { error: `Unknown action: ${row.action}` });
      result.failed++;
      continue;
    }
    let res: Awaited<ReturnType<RpcClient['rpc']>>;
    try {
      res = await client.rpc(call.fn, call.args);
    } catch (e) {
      result.stopped = true;
      result.error = e instanceof Error ? e.message : String(e);
      return result;
    }
    if (res.error && isMissingFunction(res.error, res.status)) {
      await hold(row, keys, CLOUD_UPDATE_NEEDED);
      continue;
    }
    if (res.error) {
      if (isTransientError(res.error, res.status)) {
        result.stopped = true;
        result.error = res.error.message;
        return result;
      }
      await db.outbox.update(row.id!, { error: res.error.message, waiting: null } as Partial<OutboxRow>);
      result.failed++;
      continue;
    }
    // The owner PIN a cashier's void carried is never kept once the cloud has it.
    const sent = { syncedAt: new Date().toISOString(), error: null, waiting: null } as Partial<OutboxRow>;
    if (row.payload && typeof row.payload === 'object' && (row.payload as Payload).ownerPin) sent.payload = { ...(row.payload as Payload), ownerPin: null };
    await db.outbox.update(row.id!, sent);
    result.pushed++;
  }
  return result;
}

/** Put every parked (rejected) row back in the queue. */
export async function retryFailed(): Promise<number> {
  const rows = await db.outbox.filter((r) => r.syncedAt === null && !!r.error).toArray();
  for (const r of rows) await db.outbox.update(r.id!, { error: null, waiting: null } as Partial<OutboxRow>);
  return rows.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Pull

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const DATE_KEYS = new Set([
  'createdAt', 'expectedDate', 'receivedDate', 'scheduledStart', 'scheduledEnd', 'actualStart', 'actualEnd', 'timerSince', 'openedAt', 'closedAt',
  'date', 'dueDate', 'nextDue', 'openingDate', 'voidedAt', 'reviewedAt',
]);

const camelKey = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** snake_case row from Postgres -> camelCase Dexie row (dates normalised to ISO, updated_at dropped). */
export function camelRow(r: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'updated_at') continue;
    const key = camelKey(k);
    out[key] = DATE_KEYS.has(key) && typeof v === 'string' ? new Date(v).toISOString() : v;
  }
  return out;
}

const byLine = (a: Row, b: Row) => a.line_no - b.line_no;

function jobLines(items: Row[] = []) {
  return [...items].sort(byLine).map((i) => ({
    id: i.id,
    kind: i.kind,
    refId: i.ref_id,
    name: i.name,
    qty: i.qty,
    unitPrice: Number(i.unit_price),
    durationMins: i.duration_mins,
    ...(i.short ? { short: true } : {}),
  }));
}

export interface PullTable {
  remote: string;
  local: 'staff' | 'products' | 'stock' | 'movements' | 'suppliers' | 'supplierProducts' | 'purchaseOrders' | 'customers' | 'bikes' | 'services' | 'estimates' | 'workOrders' | 'sales' | 'shifts' | 'notifications' | 'settings' | 'accounts' | 'bills' | 'expenses' | 'cashEntries' | 'refunds';
  select: string;
  fromRow: (r: Row) => Row;
  order: string; // tie-breaker column for stable paging
}

export const stockFromRow = (r: Row) => ({
  id: `${r.product_id}:${r.location}`,
  productId: r.product_id,
  location: r.location,
  quantity: r.quantity,
  reserved: r.reserved,
  reorderPoint: r.reorder_point,
  bin: r.bin,
});

/** Staff columns every signed-in role may read. */
export const STAFF_COLUMNS = 'id,name,role,skills,daily_capacity_mins,color,active,labor_share_pct,updated_at';

export const PULL_TABLES: PullTable[] = [
  // Only the public columns: pin and user_id are owner-only in the cloud (the owner gets PINs from owner_staff_secrets).
  // An older cloud (no whoami, PINs not yet owner-only) still sends pin, as it did for the app before: kept then (see applyRows).
  { remote: 'staff', local: 'staff', select: STAFF_COLUMNS, order: 'id', fromRow: (r) => { const { user_id: _drop, pin, ...rest } = r; return { ...camelRow(rest), ...(typeof pin === 'string' ? { pin } : {}) }; } },
  { remote: 'products', local: 'products', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), images: Array.isArray(r.images) ? r.images : [], cost: Number(r.cost), price: Number(r.price) }) },
  { remote: 'stock_levels', local: 'stock', select: '*', order: 'product_id', fromRow: stockFromRow },
  {
    remote: 'stock_movements', local: 'movements', select: '*', order: 'id',
    fromRow: (r) => ({
      id: r.id, productId: r.product_id, from: r.from_location, to: r.to_location, qty: r.qty, reason: r.reason,
      refId: r.ref_id, staffId: r.staff_id, note: r.note, createdAt: new Date(r.created_at).toISOString(),
    }),
  },
  { remote: 'suppliers', local: 'suppliers', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), reliability: Number(r.reliability) }) },
  { remote: 'supplier_products', local: 'supplierProducts', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), unitCost: Number(r.unit_cost) }) },
  {
    remote: 'purchase_orders', local: 'purchaseOrders', select: '*, purchase_order_items(*)', order: 'id',
    fromRow: (r) => {
      const { purchase_order_items: items = [], ...po } = r;
      return {
        ...camelRow(po),
        items: [...items].sort(byLine).map((i: Row) => ({ productId: i.product_id, qty: i.qty, unitCost: Number(i.unit_cost), receivedQty: i.received_qty })),
      };
    },
  },
  { remote: 'customers', local: 'customers', select: '*', order: 'id', fromRow: camelRow },
  { remote: 'customer_bikes', local: 'bikes', select: '*', order: 'id', fromRow: camelRow },
  { remote: 'services', local: 'services', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), laborFee: Number(r.labor_fee) }) },
  {
    remote: 'work_estimates', local: 'estimates', select: '*, work_estimate_items(*)', order: 'id',
    fromRow: (r) => {
      const { work_estimate_items: items = [], ...e } = r;
      return { ...camelRow(e), lines: jobLines(items) };
    },
  },
  {
    remote: 'work_orders', local: 'workOrders', select: '*, work_order_items(*)', order: 'id',
    fromRow: (r) => {
      const { work_order_items: items = [], ...w } = r;
      return { ...camelRow(w), deposit: Number(r.deposit), lines: jobLines(items) };
    },
  },
  {
    remote: 'sales', local: 'sales', select: '*, sale_items(*), payments(*)', order: 'id',
    fromRow: (r) => {
      const { sale_items: items = [], payments = [], ...s } = r;
      return {
        ...camelRow(s),
        subtotal: Number(r.subtotal), discount: Number(r.discount), total: Number(r.total), change: Number(r.change),
        lines: [...items].sort(byLine).map((i: Row) => ({
          productId: i.product_id, name: i.name, qty: i.qty, unitPrice: Number(i.unit_price), serial: i.serial, kind: i.kind,
          ...(i.unit_cost != null ? { unitCost: Number(i.unit_cost) } : {}),
        })),
        payments: [...payments].sort(byLine).map((p: Row) => ({ method: p.method, amount: Number(p.amount), ref: p.ref, ...(p.is_deposit != null ? { isDeposit: !!p.is_deposit } : {}) })),
      };
    },
  },
  { remote: 'shifts', local: 'shifts', select: '*', order: 'id', fromRow: camelRow },
  { remote: 'notification_logs', local: 'notifications', select: '*', order: 'id', fromRow: camelRow },
  { remote: 'settings', local: 'settings', select: '*', order: 'id', fromRow: camelRow },
  // Owner-only money tables. Other roles get zero rows back (row level security), not an error.
  { remote: 'accounts', local: 'accounts', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), openingBalance: Number(r.opening_balance) }) },
  { remote: 'bills', local: 'bills', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), amount: Number(r.amount), paid: Number(r.paid) }) },
  { remote: 'planned_expenses', local: 'expenses', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), amount: Number(r.amount) }) },
  { remote: 'cash_entries', local: 'cashEntries', select: '*', order: 'id', fromRow: (r) => ({ ...camelRow(r), amount: Number(r.amount) }) },
  // v5. A cloud without this table yet is skipped (see pullAll), never an error that stops the other tables.
  {
    remote: 'refunds', local: 'refunds', select: '*', order: 'id',
    fromRow: (r) => ({
      ...camelRow(r), amount: Number(r.amount), lines: Array.isArray(r.lines) ? r.lines : [], labor: r.labor ?? null, restock: !!r.restock,
    }),
  },
];

/** Re-read a few seconds before the last cursor, so a row committed late (or with an equal timestamp) is never missed. */
const OVERLAP_MS = 10_000;
const PAGE = 500;

/** Bookmarks are kept per login: a login that sees more (the owner) never inherits a narrower login's bookmark. */
const cursorKey = (login: string, remote: string) => `sync:pull:${login}:${remote}`;

async function getCursor(login: string, remote: string): Promise<number> {
  return (await db.counters.get(cursorKey(login, remote)))?.n ?? 0;
}

/**
 * Rows waiting to leave this device. While any exist, incoming server rows must not overwrite local state.
 * Rows held for a cloud update do not count (they could block every pull for days); they are protected like parked rows instead.
 */
const hasPending = () => db.outbox.filter((r) => r.syncedAt === null && !r.error && !isWaiting(r)).count().then((n) => n > 0);

type LocalTable = PullTable['local'];
const LOCAL_OF_REMOTE: Record<string, LocalTable> = {
  customers: 'customers', customer_bikes: 'bikes', settings: 'settings', staff: 'staff', services: 'services',
  suppliers: 'suppliers', supplier_products: 'supplierProducts', products: 'products',
};

/** Which local rows an outbox row is about, so a parked change is not silently overwritten by the next pull. */
export function touchedRows(action: string, payload: unknown): [LocalTable, string][] {
  const p = (payload ?? {}) as Payload;
  const out: [LocalTable, string][] = [];
  const add = (t: LocalTable, id: unknown) => typeof id === 'string' && id && out.push([t, id]);
  const table = UPSERT_TABLE[action];
  if (table) add(LOCAL_OF_REMOTE[table], p.id);
  switch (action) {
    case 'record_sale': add('sales', p.sale?.id); break;
    case 'complete_repair_billing': add('sales', p.sale?.id); add('workOrders', p.sale?.workOrderId); break;
    case 'create_product': add('products', p.product?.id); break;
    case 'import_products': for (const x of p.products ?? []) add('products', x?.id); break;
    case 'create_po': case 'set_po_status': add('purchaseOrders', p.id); break;
    case 'receive_po': add('purchaseOrders', p.po?.id); break;
    case 'save_estimate': add('estimates', p.id); break;
    case 'approve_estimate_to_job': add('workOrders', p.wo?.id); add('estimates', p.wo?.estimateId); break;
    case 'create_job': case 'reschedule_job': case 'set_job_status': case 'toggle_timer': case 'add_job_part': case 'add_job_labor': case 'update_job': case 'set_job_labor_share':
      add('workOrders', p.id); break;
    case 'log_notification': add('notifications', p.id); break;
    case 'open_shift': case 'close_shift': add('shifts', p.id); break;
    case 'add_bill': add('bills', p.id); break;
    case 'add_cash_entry': add('cashEntries', p.id); break;
    case 'save_account': add('accounts', p.id); break;
    case 'save_expense': add('expenses', p.id); break;
    case 'delete_supplier_product': add('supplierProducts', p.id); break;
    case 'void_sale': add('sales', p.saleId); add('workOrders', p.workOrderId); for (const e of p.entries ?? []) add('cashEntries', e?.id); break;
    case 'refund_sale': add('refunds', p.refund?.id); add('sales', p.refund?.saleId); add('cashEntries', p.entry?.id); break;
    case 'refund_deposit': add('workOrders', p.jobId); add('cashEntries', p.entry?.id); break;
    case 'mark_sale_reviewed': add('sales', p.id); break;
    case 'update_level': add('stock', p.id ?? (p.productId && p.location ? `${p.productId}:${p.location}` : undefined)); break;
  }
  return out;
}

/** Ids per local table that have a parked (refused) or held (waiting for a cloud update) change on this device. */
async function parkedIds(local: LocalTable): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const r of await db.outbox.filter((x) => x.syncedAt === null && (!!x.error || isWaiting(x))).toArray()) {
    for (const [t, id] of touchedRows(r.action, r.payload)) if (t === local) ids.add(id);
  }
  return ids;
}

export interface ApplyOptions {
  /** Owner device: keep the PINs already on this device (the cloud sends them separately). Otherwise PINs are blanked. */
  keepPins?: boolean;
}

/**
 * Write server rows into Dexie unless local changes are still waiting to be sent. Returns false if skipped.
 * Rows that have a parked change on this device are left alone, so the person can still see and retry what they typed.
 */
export async function applyRows(t: PullTable, rows: Row[], opts: ApplyOptions = {}): Promise<boolean> {
  const table = db[t.local] as unknown as { bulkPut(rows: Row[]): Promise<unknown> };
  return db.transaction('rw', [db[t.local], db.outbox], async () => {
    if (await hasPending()) return false;
    const parked = await parkedIds(t.local);
    let mapped = rows.map(t.fromRow).filter((r) => !parked.has(String(r.id)));
    if (t.local === 'products') {
      // If the cloud has no images column yet (schema not re-run), keep photos already on this device.
      const local = new Map((await db.products.bulkGet(mapped.map((r) => r.id as string))).filter(Boolean).map((p) => [p!.id, p!.images ?? []]));
      const noColumn = new Set(rows.filter((x) => x.images == null).map((x) => String(x.id)));
      mapped = mapped.map((r) => (noColumn.has(String(r.id)) && (local.get(r.id as string)?.length ?? 0) > 0 ? { ...r, images: local.get(r.id as string) } : r));
    }
    if (t.local === 'staff') {
      const local = new Map((await db.staff.bulkGet(mapped.map((r) => r.id as string))).filter(Boolean).map((x) => [x!.id, x!.pin]));
      // A PIN in the row only comes from an older cloud (the current one never sends it): use it, as the app did before.
      mapped = mapped.map((r) => ({ ...r, pin: typeof r.pin === 'string' ? r.pin : opts.keepPins ? (local.get(r.id as string) ?? '') : '' }));
    }
    await table.bulkPut(mapped);
    return true;
  });
}

// Minimal shape of the query builder used below, so this file does not need the supabase-js types at compile time.
interface QueryClient {
  from(table: string): {
    select(cols: string): {
      gte(col: string, v: string): {
        order(col: string, o: { ascending: boolean }): {
          order(col: string, o: { ascending: boolean }): {
            range(a: number, b: number): PromiseLike<{ data: Row[] | null; error: { message: string; code?: string } | null; status?: number }>;
          };
        };
      };
    };
  };
  rpc?: RpcClient['rpc'];
}

/** The signed-in user's id, or 'local' for a client without auth (tests). */
async function loginKey(c: { auth?: RpcClient['auth'] }): Promise<string> {
  if (!c.auth) return 'local';
  try {
    const s = (await c.auth.getSession()).data.session as { user?: { id?: string } } | null;
    return s?.user?.id ?? 'local';
  } catch {
    return 'local';
  }
}

/** Owner device: copy the PINs from the cloud onto the local staff rows (only the owner may read them). */
async function applyOwnerPins(client: { rpc?: RpcClient['rpc'] }): Promise<void> {
  if (!client.rpc) return;
  const { data, error } = await client.rpc('owner_staff_secrets', {});
  if (error || !Array.isArray(data)) return;
  await db.transaction('rw', db.staff, async () => {
    for (const r of data as { id: string; pin: string }[]) await db.staff.update(r.id, { pin: r.pin ?? '' });
  });
}

export async function pullAll(
  client: QueryClient & { auth?: RpcClient['auth'] },
  onProgress?: (done: number, of: number) => void,
  login: DeviceLogin | null = deviceLogin(),
): Promise<{ rows: number; error?: string; skipped?: boolean }> {
  let total = 0;
  let tablesDone = 0;
  if (!(await hasSession(client))) return { rows: 0, error: SIGN_IN_NEEDED };
  const who = await loginKey(client);
  const known = !!login && !!login.role && (who === 'local' || login.userId === who);
  const owner = known && login!.role === 'owner';
  // Unknown login (a cloud without whoami yet): leave PINs as they are. Known non-owner: no PINs on this device.
  for (const t of PULL_TABLES) {
    let cursor = await getCursor(who, t.remote);
    let newest = cursor;
    let got = 0;
    const since = new Date(Math.max(0, cursor - OVERLAP_MS)).toISOString();
    // Older cloud without whoami: PINs are not owner-only there yet and nothing else brings them, so ask for them as the
    // app did before. Only when whoami is missing (not on a passing error): on the current cloud pin is not readable.
    let cols = t.remote === 'staff' && noWhoami ? `${t.select},pin` : t.select;
    for (let offset = 0; ; offset += PAGE) {
      const page = (c: string) =>
        client
          .from(t.remote)
          .select(c)
          .gte('updated_at', since)
          .order('updated_at', { ascending: true })
          .order(t.order, { ascending: true })
          .range(offset, offset + PAGE - 1);
      let { data, error, status } = await page(cols);
      // An older cloud without one of the listed columns: take whatever columns it has (fromRow drops pin and user_id).
      // Only for a missing column: a permission error (42501) must never widen the select.
      if (error && cols !== '*' && isMissingColumn(error)) {
        cols = '*';
        ({ data, error, status } = await page(cols));
      }
      // A table this cloud does not have yet (schema.sql not run again): nothing to pull from it, carry on with the rest.
      if (error && isMissingTable(error, status ?? 0)) break;
      if (error) return { rows: total, error: `${t.remote}: ${error.message}${status ? ` (${status})` : ''}` };
      const rows = data ?? [];
      if (rows.length) {
        if (!(await applyRows(t, rows, { keepPins: owner || !known }))) return { rows: total, skipped: true };
        total += rows.length;
        got += rows.length;
        for (const r of rows) newest = Math.max(newest, new Date(r.updated_at).getTime());
      }
      if (rows.length < PAGE) break;
    }
    if (t.local === 'staff') {
      // Every owner pull refreshes the PINs (also when no staff row changed, e.g. right after the cloud was upgraded).
      if (owner) await applyOwnerPins(client);
      // A staff phone that still holds PINs from before the upgrade drops them.
      else if (known && got === 0 && !(await hasPending())) await db.staff.filter((x) => !!x.pin).modify({ pin: '' });
    }
    if (newest > cursor) {
      cursor = newest;
      await db.counters.put({ id: cursorKey(who, t.remote), n: cursor });
    }
    onProgress?.(++tablesDone, PULL_TABLES.length);
  }
  return { rows: total };
}

// ---------------------------------------------------------------------------------------------------------------
// Who this device's login is (from the cloud's whoami RPC), kept so the app can lock a staff phone to its person.

export interface DeviceLogin {
  userId: string;
  staffId: string | null;
  role: Role | null;
  name?: string | null;
}
const LOGIN_KEY = 'bm.login';
export const LOGIN_EVENT = 'bm-login';

export function deviceLogin(): DeviceLogin | null {
  try {
    const v = localStorage.getItem(LOGIN_KEY);
    return v ? (JSON.parse(v) as DeviceLogin) : null;
  } catch {
    return null;
  }
}

export function saveDeviceLogin(v: DeviceLogin | null): void {
  try {
    const before = localStorage.getItem(LOGIN_KEY);
    const after = v ? JSON.stringify(v) : null;
    if (before === after) return;
    if (after) localStorage.setItem(LOGIN_KEY, after);
    else localStorage.removeItem(LOGIN_KEY);
  } catch {
    /* private mode */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOGIN_EVENT));
}

/** Ask the cloud now who the signed-in login is (and remember it). Null when not signed in or no cloud. */
export async function whoamiNow(): Promise<DeviceLogin | null> {
  if (!syncEnabled() || !(await currentLogin())) return null;
  try {
    return await refreshWhoami(await getClient());
  } catch {
    return deviceLogin();
  }
}

let noWhoami = false;
/** True when the last whoami call found an older cloud without whoami (schema.sql not run again yet). */
export const cloudLacksWhoami = () => noWhoami;

/**
 * Ask the cloud who this login is and remember it. Any error, including an older cloud without whoami, leaves the
 * remembered login exactly as it was: a device that was in use before keeps working as before (open switcher, PINs kept).
 */
export async function refreshWhoami(c: { rpc: RpcClient['rpc'] }): Promise<DeviceLogin | null> {
  const { data, error, status } = await c.rpc('whoami', {});
  if (error) {
    noWhoami = isMissingFunction(error, status);
    return deviceLogin();
  }
  noWhoami = false;
  const d = (data ?? {}) as { userId?: string; staffId?: string | null; role?: Role | null; name?: string | null };
  const v = d.userId ? { userId: d.userId, staffId: d.staffId ?? null, role: d.role ?? null, name: d.name ?? null } : null;
  saveDeviceLogin(v);
  return v;
}

// ---------------------------------------------------------------------------------------------------------------
// Engine

export interface SyncStatus {
  /** false when the build has no Supabase keys: nothing syncs and the app is purely local */
  enabled: boolean;
  /** rows waiting to be sent */
  pending: number;
  /** rows the server rejected (see retryFailed) */
  failed: number;
  /** of `pending`, rows held until the shop cloud is updated (schema.sql run again) */
  waitingUpdate: number;
  lastSyncedAt: string | null;
  /** the last request reached the server */
  connected: boolean;
  /** the realtime channel is live */
  realtime: boolean;
  signedIn: boolean;
  error: string | null;
}

const env = import.meta.env as Record<string, string | undefined>;
/** True when this build has the Supabase URL and key. Read lazily so tests can stub the env. */
export const cloudConfigured = () => !!(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
export const syncEnabled = cloudConfigured;

const state = { lastSyncedAt: null as string | null, connected: false, realtime: false, signedIn: false, error: null as string | null };

export async function syncStatus(): Promise<SyncStatus> {
  const [pending, failed, waitingUpdate] = await Promise.all([
    db.outbox.filter((r) => r.syncedAt === null && !r.error).count(),
    db.outbox.filter((r) => r.syncedAt === null && !!r.error).count(),
    db.outbox.filter((r) => r.syncedAt === null && !r.error && isWaiting(r)).count(),
  ]);
  return { enabled: syncEnabled(), pending, failed, waitingUpdate, ...state };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;
let client: Client | null = null;
let starting: Promise<Client> | null = null;

async function getClient(): Promise<Client> {
  if (client) return client;
  starting ??= import('@supabase/supabase-js').then(({ createClient }) => {
    client = createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: true, autoRefreshToken: true } });
    return client;
  });
  return starting;
}

/** The signed-in cloud login (email) or null. Never throws. */
export async function currentLogin(): Promise<{ email: string } | null> {
  if (!syncEnabled()) return null;
  try {
    const s = (await (await getClient()).auth.getSession()).data.session;
    state.signedIn = !!s;
    return s ? { email: s.user?.email ?? '' } : null;
  } catch {
    return null;
  }
}

/** Sign this device in. RPCs need a Supabase user whose id is set as staff.user_id. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!syncEnabled()) return 'Cloud sync is not set up in this build';
  const c = await getClient();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) return error.message;
  state.signedIn = true;
  void kick();
  return null;
}

/** How many changes on this device have not reached the cloud (waiting plus refused). */
export async function unsentCount(): Promise<number> {
  return db.outbox.filter((r) => r.syncedAt === null).count();
}

/** Remove every trace of the shop from this device: all local tables, pull bookmarks, who is signed in, the device code. */
export async function wipeLocalData(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
  try {
    for (const k of ['bm.staff', LOGIN_KEY, DEVICE_KEY, 'bm.setupPending']) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOGIN_EVENT));
}

/**
 * Sign this device out of the cloud and wipe the shop's data from it, so the next login starts clean.
 * Refuses (returns a message) while changes are still waiting to be sent, unless `force` is true.
 */
export async function signOut(opts: { force?: boolean } = {}): Promise<string | null> {
  const unsent = await unsentCount();
  if (unsent > 0 && !opts.force) {
    return `${unsent} change${unsent === 1 ? ' has' : 's have'} not reached the cloud yet. Signing out now would lose ${unsent === 1 ? 'it' : 'them'}.`;
  }
  if (syncEnabled()) {
    try {
      await (await getClient()).auth.signOut();
    } catch {
      /* offline: the local wipe still happens */
    }
  }
  state.signedIn = false;
  state.connected = false;
  state.error = SIGN_IN_NEEDED;
  await wipeLocalData();
  return null;
}


/** Owner: make a one-time code that links one phone's login to this staff member (lasts 30 minutes). */
export async function createJoinCode(staffId: string): Promise<{ code: string; expiresAt: string } | { error: string }> {
  if (!syncEnabled()) return { error: 'Cloud sync is not set up in this build' };
  if (!(await currentLogin())) return { error: 'Sign in first' };
  const { data, error, status } = await (await getClient()).rpc('create_join_code', { p_staff_id: staffId });
  if (error) return { error: isMissingFunction(error, status) ? CLOUD_UPDATE_NEEDED : error.message };
  const d = data as { code: string; expiresAt: string };
  return { code: d.code, expiresAt: new Date(d.expiresAt).toISOString() };
}

export interface JoinResult {
  ok: boolean;
  staffId?: string;
  role?: Role;
  name?: string;
  error?: string;
  locked?: boolean;
}

/** Staff phone: type the code from the owner's screen. Links this login to that person. */
export async function redeemJoinCode(code: string): Promise<JoinResult> {
  if (!syncEnabled()) return { ok: false, error: 'Cloud sync is not set up in this build' };
  if (!(await currentLogin())) return { ok: false, error: 'Sign in first' };
  const c = await getClient();
  const { data, error, status } = await c.rpc('redeem_join_code', { p_code: code });
  if (error) return { ok: false, error: isMissingFunction(error, status) ? `${CLOUD_UPDATE_NEEDED}. Ask the owner` : error.message };
  const d = (data ?? {}) as JoinResult;
  if (!d.ok) return { ok: false, error: d.error ?? 'That code did not work', locked: !!d.locked };
  await refreshWhoami(c);
  void kick();
  return d;
}

/** Claim this device's code (PH1, PC2 ...) in the cloud so no other device prints the same receipt numbers. */
export async function claimDeviceCode(code: string): Promise<string | null> {
  if (!syncEnabled()) return null;
  const { error, status } = await (await getClient()).rpc('claim_device_code', { p_code: code });
  if (!error) return null;
  if (isMissingFunction(error, status)) return null; // cloud schema not updated yet: nothing to check against
  return error.message;
}

/** Download the shop's data now (used by the setup wizard). Reports progress per table. Never throws. */
export async function pullNow(onProgress?: (done: number, of: number) => void): Promise<{ rows: number; error?: string; skipped?: boolean }> {
  if (!syncEnabled()) return { rows: 0, error: 'Cloud sync is not set up in this build' };
  try {
    return await pullAll((await getClient()) as QueryClient, onProgress);
  } catch (e) {
    return { rows: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * One-time: send this device's catalogue and opening stock to an empty cloud. The signed-in user becomes the owner.
 * `setupToken` is the code the owner made in the Supabase SQL editor. Pass the same `idem` when trying again after
 * a lost answer, so the cloud returns the first result instead of refusing.
 */
export async function uploadLocalSnapshot(
  ownerStaffId: string | undefined,
  setupToken: string,
  idem: string = newId(),
): Promise<{ error: string; transient: boolean } | null> {
  if (!syncEnabled()) return { error: 'Cloud sync is not set up in this build', transient: false };
  if (!(await currentLogin())) return { error: 'Sign in first', transient: false };
  const c = await getClient();
  const data = {
    settings: await db.settings.toArray(), staff: await db.staff.toArray(), suppliers: await db.suppliers.toArray(),
    services: await db.services.toArray(), customers: await db.customers.toArray(), bikes: await db.bikes.toArray(),
    products: await db.products.toArray(), supplierProducts: await db.supplierProducts.toArray(), stock: await db.stock.toArray(),
  };
  let res: { error: { message: string; code?: string } | null; status: number };
  try {
    res = await c.rpc('bootstrap_import', { p_idem: idem, p_data: { ...data, ownerStaffId }, p_setup_token: setupToken });
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e), transient: true };
  }
  // An older cloud (bootstrap_import without the setup code) is not a network problem: nothing was saved there, so undo and say why.
  if (res.error && isMissingFunction(res.error, res.status)) return { error: CLOUD_UPDATE_NEEDED, transient: false };
  if (res.error) return { error: res.error.message, transient: isTransientError(res.error, res.status) };
  await refreshWhoami(c);
  void kick();
  return null;
}

export { newId };

let running = false;
let again = false;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Run push then pull now (or as soon as the current run ends). */
async function kick(): Promise<void> {
  if (!syncEnabled()) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    const c = await getClient();
    const session = (await c.auth.getSession()).data.session;
    state.signedIn = !!session;
    if (!session) {
      state.error = SIGN_IN_NEEDED;
      state.connected = false;
      schedule(true);
      return;
    }
    await refreshWhoami(c as RpcClient);
    const pushed = await pushOutbox(c as RpcClient);
    if (pushed.stopped) {
      state.connected = false;
      state.error = pushed.error ?? 'Offline';
      schedule(true);
      return;
    }
    const pulled = await pullAll(c as QueryClient);
    if (pulled.error) {
      state.connected = false;
      state.error = pulled.error;
      schedule(true);
      return;
    }
    failures = 0;
    state.connected = true;
    state.error = null;
    state.lastSyncedAt = new Date().toISOString();
    schedule(false);
  } catch (e) {
    state.connected = false;
    state.error = e instanceof Error ? e.message : String(e);
    schedule(true);
  } finally {
    running = false;
    if (again) {
      again = false;
      void kick();
    }
  }
}

/** Next run: 30 s after a good cycle; after a failure back off 2, 4, 8 ... up to 60 s (plus jitter). */
function schedule(failed: boolean) {
  if (timer) clearTimeout(timer);
  failures = failed ? failures + 1 : 0;
  const delay = failed ? Math.min(60_000, 2000 * 2 ** Math.min(failures - 1, 5)) + Math.random() * 1000 : 30_000;
  timer = setTimeout(() => void kick(), delay);
}

let stopFn: (() => void) | null = null;

/**
 * Start background sync. Safe to call more than once. Returns a stop function.
 * Does nothing (and returns a no-op) when the Supabase keys are not set.
 */
export function startSync(): () => void {
  if (!syncEnabled()) return () => {};
  if (stopFn) return stopFn;

  const onOnline = () => void kick();
  const onVisible = () => document.visibilityState === 'visible' && void kick();
  const onNewOutbox = () => void setTimeout(() => void kick(), 300);
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  db.outbox.hook('creating', onNewOutbox);

  let channel: { unsubscribe(): unknown } | null = null;
  let pullSoon: ReturnType<typeof setTimeout> | null = null;
  void getClient().then((c) => {
    const bump = () => {
      if (pullSoon) clearTimeout(pullSoon);
      pullSoon = setTimeout(() => void kick(), 400);
    };
    channel = c
      .channel('bikemoko-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_levels' }, (msg: { new?: Row }) => {
        const t = PULL_TABLES.find((x) => x.remote === 'stock_levels')!;
        if (state.signedIn && msg.new && msg.new.product_id) void applyRows(t, [msg.new]);
        bump();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_orders' }, bump)
      .subscribe((status: string) => {
        state.realtime = status === 'SUBSCRIBED';
      });
  });

  void kick();
  stopFn = () => {
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    db.outbox.hook('creating').unsubscribe(onNewOutbox);
    if (timer) clearTimeout(timer);
    if (pullSoon) clearTimeout(pullSoon);
    void channel?.unsubscribe();
    state.realtime = false;
    stopFn = null;
  };
  return stopFn;
}
