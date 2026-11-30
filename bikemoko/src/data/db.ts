// Local database (IndexedDB via Dexie). Works fully offline.
// Every write action also lands in `outbox`, which the Supabase sync pushes
// to the cloud when the shop is online, so all devices share one truth.
import Dexie, { type Table } from 'dexie';
import { manilaParts } from '@/domain/dates';
import type {
  Account,
  Bill,
  CashEntry,
  PlannedExpense,
  Customer,
  CustomerBike,
  Estimate,
  NotificationLog,
  Product,
  PurchaseOrder,
  Refund,
  Sale,
  Service,
  Settings,
  Shift,
  Staff,
  StockLevel,
  StockMovement,
  Supplier,
  SupplierProduct,
  WorkOrder,
} from '@/domain/types';

export interface Counter {
  id: string;
  n: number;
}

export interface OutboxRow {
  id?: number;
  action: string;
  payload: unknown;
  createdAt: string;
  syncedAt: string | null;
  error: string | null;
  /** Needs review: the owner looked at this refused change and marked it checked. */
  reviewedAt?: string | null;
  reviewedBy?: string | null;
}

export class BikemokoDB extends Dexie {
  staff!: Table<Staff, string>;
  products!: Table<Product, string>;
  stock!: Table<StockLevel, string>;
  movements!: Table<StockMovement, string>;
  suppliers!: Table<Supplier, string>;
  supplierProducts!: Table<SupplierProduct, string>;
  purchaseOrders!: Table<PurchaseOrder, string>;
  customers!: Table<Customer, string>;
  bikes!: Table<CustomerBike, string>;
  services!: Table<Service, string>;
  estimates!: Table<Estimate, string>;
  workOrders!: Table<WorkOrder, string>;
  sales!: Table<Sale, string>;
  shifts!: Table<Shift, string>;
  notifications!: Table<NotificationLog, string>;
  settings!: Table<Settings, string>;
  counters!: Table<Counter, string>;
  outbox!: Table<OutboxRow, number>;
  accounts!: Table<Account, string>;
  bills!: Table<Bill, string>;
  expenses!: Table<PlannedExpense, string>;
  cashEntries!: Table<CashEntry, string>;
  refunds!: Table<Refund, string>;

  constructor(name = 'bikemoko') {
    super(name);
    this.version(1).stores({
      staff: 'id, role',
      products: 'id, sku, barcode, name, category, brand',
      stock: 'id, productId, location',
      movements: 'id, productId, reason, refId, createdAt',
      suppliers: 'id, name',
      supplierProducts: 'id, supplierId, productId',
      purchaseOrders: 'id, poNo, supplierId, status, createdAt',
      customers: 'id, name, phone',
      bikes: 'id, customerId, serial',
      services: 'id, category',
      estimates: 'id, estNo, customerId, status, createdAt',
      workOrders: 'id, jobNo, customerId, mechanicId, status, scheduledStart',
      sales: 'id, receiptNo, customerId, workOrderId, shiftId, createdAt',
      shifts: 'id, staffId, openedAt',
      notifications: 'id, customerId, workOrderId, createdAt',
      settings: 'id',
      counters: 'id',
      outbox: '++id, syncedAt, createdAt',
    });
    // v2: cash flow, supplier terms, mechanic labour split, category item codes.
    this.version(2)
      .stores({
        accounts: 'id',
        bills: 'id, supplierId, poId, status, dueDate',
        expenses: 'id, category, nextDue',
        cashEntries: 'id, date, accountId, category, refType, refId',
      })
      .upgrade(async (tx) => {
        await tx.table('staff').toCollection().modify((s) => {
          if (s.laborSharePct == null) s.laborSharePct = 65;
        });
        await tx.table('suppliers').toCollection().modify((s) => {
          if (!s.terms) s.terms = 'cash_on_delivery';
        });
        await tx.table('purchaseOrders').toCollection().modify((p) => {
          if (!p.terms) p.terms = 'cash_on_delivery';
        });
        await tx.table('workOrders').toCollection().modify((w) => {
          if (w.laborSharePct === undefined) w.laborSharePct = null;
        });
        await tx.table('sales').toCollection().modify((x) => {
          if (x.labor === undefined) x.labor = null;
        });
      });
    // v3: product photos.
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        await tx.table('products').toCollection().modify((p) => {
          if (!Array.isArray(p.images)) p.images = [];
        });
      });
    // v4: monthly expenses remember the day of the month they belong on.
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        await tx.table('expenses').toCollection().modify((e) => {
          if (e.anchorDay == null && e.frequency === 'monthly') e.anchorDay = manilaParts(e.nextDue).day;
        });
      });
    // v5: voids, refunds and the Needs review list.
    this.version(5)
      .stores({ refunds: 'id, refundNo, saleId, shiftId, createdAt' })
      .upgrade(async (tx) => {
        await tx.table('sales').toCollection().modify((x) => {
          if (x.reviewStock === undefined) x.reviewStock = false;
          if (x.reviewedAt === undefined) x.reviewedAt = null;
          if (x.voidedAt === undefined) x.voidedAt = null;
        });
      });
  }
}

export let db = new BikemokoDB();

/** Tests use a fresh database each time. */
export function useTestDb(name: string) {
  db = new BikemokoDB(name);
  return db;
}

export async function nextNo(key: string): Promise<number> {
  const c = await db.counters.get(key);
  const n = (c?.n ?? 0) + 1;
  await db.counters.put({ id: key, n });
  return n;
}
