// What each role may do from a screen. Mirrors the role list each cloud RPC checks (app.require_role in
// supabase/schema.sql); permissions.test.ts fails if the two drift apart. Screens hide what a role cannot do,
// so a cashier never queues a change the cloud would refuse.
import type { Role } from '@/domain/types';
import type { SessionRole } from './session';
import { routeAllowed } from './nav';

export type Action =
  | 'product.edit' // create or edit products, photos (create_products, upsert_row products)
  | 'stock.transfer' // move stock between Store and Warehouse (transfer_stock)
  | 'stock.count' // physical count corrections (adjust_stock)
  | 'stock.level' // reorder point and bin (update_level)
  | 'po.receive' // receive a delivery (receive_po)
  | 'sale.record' // sell at the POS (record_sale)
  | 'sale.void' // void a sale; a cashier only in the open shift and with the owner PIN (void_sale)
  | 'sale.refund' // refund a sale or hand back a deposit, owner only (refund_sale, refund_deposit)
  | 'sale.review'; // mark a flagged sale checked in Needs review (mark_sale_reviewed)

/** Each action, the roles that may do it, and the cloud RPC that checks the same thing (for the drift test). */
export const PERMISSIONS: Record<Action, { roles: Role[]; rpc: string; table?: string }> = {
  'product.edit': { roles: ['owner', 'warehouse'], rpc: 'upsert_row', table: 'products' },
  'stock.transfer': { roles: ['owner', 'warehouse'], rpc: 'transfer_stock' },
  'stock.count': { roles: ['owner', 'warehouse'], rpc: 'adjust_stock' },
  'stock.level': { roles: ['owner', 'warehouse'], rpc: 'update_level' },
  'po.receive': { roles: ['owner', 'warehouse'], rpc: 'receive_po' },
  'sale.record': { roles: ['owner', 'cashier', 'advisor'], rpc: 'record_sale' },
  'sale.void': { roles: ['owner', 'cashier'], rpc: 'void_sale' },
  'sale.refund': { roles: ['owner'], rpc: 'refund_sale' },
  'sale.review': { roles: ['owner'], rpc: 'mark_sale_reviewed' },
};

export const can = (role: SessionRole, action: Action): boolean => role !== 'none' && PERMISSIONS[action].roles.includes(role);

/** Selling also needs the POS screen to be open to that role. */
export const canSell = (role: SessionRole) => can(role, 'sale.record') && routeAllowed(role, '/pos');
