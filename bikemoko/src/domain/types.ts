// Shared data contract for every module. Mirrors supabase/schema.sql.
// Money is always stored as integer centavos (₱1.00 = 100) so totals never drift.

export type ID = string;
export type ISODate = string;
export type Centavos = number;

export type LocationCode = 'STORE' | 'WAREHOUSE';
export const LOCATIONS: LocationCode[] = ['STORE', 'WAREHOUSE'];

export type Role = 'owner' | 'cashier' | 'advisor' | 'mechanic' | 'warehouse';

export interface Staff {
  id: ID;
  name: string;
  role: Role;
  pin: string; // 4-digit quick-switch PIN on shared devices
  skills: string[];
  dailyCapacityMins: number;
  color: string; // calendar lane colour
  active: boolean;
  laborSharePct: number; // mechanic's share of labour: 65 (shop keeps 35) or 100
}

export interface Product {
  id: ID;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  isSerialized: boolean;
  isBundle: boolean;
  bundleItems: { productId: ID; qty: number }[];
  images: string[]; // JPEG data URLs, first is the main photo
  cost: Centavos;
  price: Centavos;
  unit: string;
  active: boolean;
  createdAt: ISODate;
}

export interface StockLevel {
  id: string; // `${productId}:${location}`
  productId: ID;
  location: LocationCode;
  quantity: number; // on hand
  reserved: number; // held for approved repair jobs
  reorderPoint: number;
  bin: string;
}

export type MovementReason =
  | 'sale'
  | 'po_receive'
  | 'transfer'
  | 'repair'
  | 'adjustment'
  | 'return'
  | 'opening';

// Immutable ledger. Stock is never changed without one of these.
export interface StockMovement {
  id: ID;
  productId: ID;
  from: LocationCode | null;
  to: LocationCode | null;
  qty: number; // always positive
  reason: MovementReason;
  refId: ID | null;
  staffId: ID | null;
  note: string;
  createdAt: ISODate;
}

export interface Supplier {
  id: ID;
  name: string;
  contact: string;
  phone: string;
  avgLeadDays: number;
  reliability: number; // 0..1, share of POs delivered on time
  active: boolean;
  terms: PaymentTerms;
}

/** When a supplier must be paid. */
export type PaymentTerms = 'cash_on_order' | 'cash_on_delivery' | 'net30' | 'net60';
export const TERMS_LABEL: Record<PaymentTerms, string> = {
  cash_on_order: 'Cash when ordering',
  cash_on_delivery: 'Cash on delivery',
  net30: '30 days',
  net60: '60 days',
};

export interface SupplierProduct {
  id: ID;
  supplierId: ID;
  productId: ID;
  supplierSku: string;
  unitCost: Centavos;
  leadDays: number;
  moq: number;
}

export type POStatus = 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';

export interface POItem {
  productId: ID;
  qty: number;
  unitCost: Centavos;
  receivedQty: number;
}

export interface PurchaseOrder {
  id: ID;
  poNo: string;
  supplierId: ID;
  status: POStatus;
  items: POItem[];
  notes: string;
  createdAt: ISODate;
  expectedDate: ISODate | null;
  receivedDate: ISODate | null;
  terms: PaymentTerms; // copied from the supplier when the PO is made, can be changed per PO
}

export type Channel = 'sms' | 'messenger' | 'viber';

export interface Customer {
  id: ID;
  name: string;
  phone: string;
  messenger: string; // Facebook username or profile link, optional
  channel: Channel;
  notes: string;
  createdAt: ISODate;
}

export interface CustomerBike {
  id: ID;
  customerId: ID;
  brand: string;
  model: string;
  serial: string;
  color: string;
  notes: string;
}

export interface Service {
  id: ID;
  name: string;
  category: string;
  laborFee: Centavos;
  durationMins: number;
  checklist: string[];
  active: boolean;
}

export type LineKind = 'labor' | 'part';

export interface JobLine {
  id: ID;
  kind: LineKind;
  refId: ID; // serviceId or productId
  name: string;
  qty: number;
  unitPrice: Centavos;
  durationMins: number; // per unit, labour only
  short?: boolean; // part was out of stock when the job was booked
}

export type EstimateStatus = 'draft' | 'sent' | 'approved' | 'declined' | 'converted';

export interface Estimate {
  id: ID;
  estNo: string;
  customerId: ID;
  bikeId: ID | null;
  lines: JobLine[];
  status: EstimateStatus;
  complaint: string;
  createdAt: ISODate;
}

export type JobStatus =
  | 'scheduled'
  | 'checked_in'
  | 'in_repair'
  | 'waiting_parts'
  | 'quality_check'
  | 'ready'
  | 'completed'
  | 'cancelled';

export const BAYS = ['Bay 1', 'Bay 2', 'Bay 3'] as const;

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface WorkOrder {
  id: ID;
  jobNo: string;
  estimateId: ID | null;
  customerId: ID;
  bikeId: ID | null;
  mechanicId: ID | null;
  bay: string;
  scheduledStart: ISODate;
  scheduledEnd: ISODate;
  actualStart: ISODate | null;
  actualEnd: ISODate | null;
  timerSince: ISODate | null; // set while the timer is running
  workedMins: number; // accumulated timer minutes
  status: JobStatus;
  lines: JobLine[];
  checklist: ChecklistItem[];
  complaint: string;
  intakeNotes: string;
  photos: string[]; // data URLs or storage paths
  deposit: Centavos;
  laborSharePct: number | null; // per-job override of the mechanic's share; null = use mechanic default
  createdAt: ISODate;
}

export type PayMethod = 'cash' | 'gcash' | 'maya' | 'bank' | 'card';

export interface Payment {
  method: PayMethod;
  amount: Centavos;
  ref: string;
  /** True only for the deposit the app carries over from the job. Cashier-typed refs never set it. Older sales used ref 'Deposit'. */
  isDeposit?: boolean;
}

export interface SaleLine {
  productId: ID | null; // null for labour lines
  name: string;
  qty: number;
  unitPrice: Centavos;
  serial: string;
  kind: LineKind;
  /** What one unit cost when it was sold (bundles: the sum of their parts). Older sales have none, so reports fall back to the product cost. */
  unitCost?: Centavos;
}

export interface Sale {
  id: ID;
  receiptNo: string;
  lines: SaleLine[];
  payments: Payment[];
  subtotal: Centavos;
  discount: Centavos;
  total: Centavos;
  change: Centavos;
  workOrderId: ID | null;
  customerId: ID | null;
  staffId: ID | null;
  shiftId: ID | null;
  voided: boolean;
  createdAt: ISODate;
  labor: LaborShare | null; // snapshot taken at billing, never recalculated
  /** When the sale was voided. Sales voided before this field existed have none (their money was never counted). */
  voidedAt?: ISODate | null;
  voidedBy?: ID | null;
  voidReason?: string;
  /** Set by the cloud when a sale needed fixing (stock below zero, price replaced, number taken). */
  reviewStock?: boolean;
  reviewNote?: string;
  /** The owner looked at this sale in Needs review. */
  reviewedAt?: ISODate | null;
  reviewedBy?: ID | null;
}

/** One sale line handed back on a refund. lineIndex is the line's place in Sale.lines. */
export interface RefundLine {
  lineIndex: number;
  productId: ID | null;
  name: string;
  qty: number;
  unitPrice: Centavos;
  kind: LineKind;
  serial: string;
  unitCost?: Centavos;
}

/**
 * Money and goods handed back after a sale. The sale itself is never edited.
 * `labor` is a negative adjustment to the mechanic's share (net, mechanic and shop are 0 or below).
 */
export interface Refund {
  id: ID;
  refundNo: string;
  saleId: ID;
  receiptNo: string;
  lines: RefundLine[];
  amount: Centavos;
  accountId: AccountId;
  reason: string;
  restock: boolean;
  labor: LaborShare | null;
  customerId: ID | null;
  staffId: ID | null;
  shiftId: ID | null;
  createdAt: ISODate;
}

/** How the labour on one bill is split. Snapshot so rate changes never rewrite history. */
export interface LaborShare {
  mechanicId: ID;
  pct: number; // mechanic's share, e.g. 65 or 100
  net: Centavos; // labour after its part of any discount
  mechanic: Centavos;
  shop: Centavos;
}

export interface Shift {
  id: ID;
  staffId: ID;
  openedAt: ISODate;
  closedAt: ISODate | null;
  openingCash: Centavos;
  countedCash: Centavos | null;
}

export type NotifyTrigger =
  | 'appointment_confirmed'
  | 'estimate_ready'
  | 'waiting_parts'
  | 'ready_for_pickup'
  | 'follow_up';

export interface NotificationLog {
  id: ID;
  customerId: ID;
  workOrderId: ID | null;
  channel: Channel;
  trigger: NotifyTrigger;
  body: string;
  createdAt: ISODate;
}

export interface Settings {
  id: 'shop';
  shopName: string;
  address: string;
  phone: string;
  facebookPage: string;
  receiptFooter: string;
  warrantyDays: number;
  deadStockDays: number;
  followUpDays: number;
  openHour: number;
  closeHour: number;
}

// ---------- Cash flow ----------

export type AccountId = 'cash' | 'gcash' | 'maya' | 'bank';

export interface Account {
  id: AccountId;
  name: string;
  openingBalance: Centavos;
  openingDate: ISODate; // money before this date is in the opening balance
}

export type ExpenseCategory =
  | 'supplier'
  | 'utilities'
  | 'rent'
  | 'payroll'
  | 'commission'
  | 'tax'
  | 'incentives'
  | 'marketing'
  | 'transfer'
  | 'other';

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  supplier: 'Supplier bills',
  utilities: 'Utilities',
  rent: 'Rent',
  payroll: 'Payroll',
  commission: 'Mechanic labour share',
  tax: 'Tax',
  incentives: 'Sales incentives',
  marketing: 'Marketing',
  transfer: 'Transfer between accounts',
  other: 'Other',
};

/** Money owed to a supplier for goods received (or ordered, for cash-on-order suppliers). */
export interface Bill {
  id: ID;
  supplierId: ID;
  poId: ID | null;
  amount: Centavos;
  paid: Centavos;
  dueDate: ISODate;
  status: 'open' | 'partial' | 'paid';
  notes: string;
  createdAt: ISODate;
}

/** A planned or recurring cost: utilities, payroll, tax, incentives, marketing. */
export interface PlannedExpense {
  id: ID;
  name: string;
  category: ExpenseCategory;
  amount: Centavos;
  frequency: 'once' | 'weekly' | 'monthly';
  nextDue: ISODate; // next date it must be paid
  /** Monthly only: the day of the month it is meant to fall on (e.g. 31), so a short month does not move it for good. */
  anchorDay?: number | null;
  accountId: AccountId;
  active: boolean;
}

/**
 * Every peso in or out that is not a sale. Sales money is read from Sales
 * (one source of truth); deposits, bill payments, expenses and payouts live here.
 */
export interface CashEntry {
  id: ID;
  date: ISODate;
  direction: 'in' | 'out';
  accountId: AccountId;
  amount: Centavos; // always positive
  category: ExpenseCategory | 'deposit' | 'other_income' | 'adjustment';
  refType: 'bill' | 'expense' | 'payout' | 'deposit' | 'transfer' | 'manual' | 'void' | 'refund';
  refId: ID | null;
  note: string;
  staffId: ID | null;
}
