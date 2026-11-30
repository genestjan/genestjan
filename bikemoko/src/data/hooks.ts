// Live queries: screens re-render automatically when the database changes.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { Product, StockLevel, Staff, Customer, Supplier, Service, Settings } from '@/domain/types';
import { levelId } from '@/domain/stock';

export { useLiveQuery };

const EMPTY: never[] = [];

/**
 * `useXLoaded` hooks return `undefined` until the first read finishes, so a screen can tell "still loading"
 * from "really empty". The plain `useX` hooks keep returning a stable empty array while loading, which is
 * fine for lists that just render nothing for a moment.
 */
export const useProductsLoaded = () => useLiveQuery(() => db.products.toArray(), []);
export const useStockLoaded = () => useLiveQuery(() => db.stock.toArray(), []);
export const useStaffLoaded = () => useLiveQuery(() => db.staff.toArray(), []);
export const useCustomersLoaded = () => useLiveQuery(() => db.customers.toArray(), []);
export const useSuppliersLoaded = () => useLiveQuery(() => db.suppliers.toArray(), []);
export const useServicesLoaded = () => useLiveQuery(() => db.services.toArray(), []);

export const useProducts = () => useProductsLoaded() ?? (EMPTY as Product[]);
export const useStock = () => useStockLoaded() ?? (EMPTY as StockLevel[]);
export const useStaff = () => useStaffLoaded() ?? (EMPTY as Staff[]);
export const useCustomers = () => useCustomersLoaded() ?? (EMPTY as Customer[]);
export const useSuppliers = () => useSuppliersLoaded() ?? (EMPTY as Supplier[]);
export const useServices = () => useServicesLoaded() ?? (EMPTY as Service[]);
export const useSettings = () => useLiveQuery(() => db.settings.get('shop'), []) as Settings | undefined;

/** Map of `${productId}:${location}` to level, for fast lookups in lists. */
export function useStockMap() {
  const stock = useStock();
  const map = new Map(stock.map((s) => [s.id, s]));
  return {
    stock,
    get: (productId: string, loc: 'STORE' | 'WAREHOUSE') => map.get(levelId(productId, loc)),
  };
}

export const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
