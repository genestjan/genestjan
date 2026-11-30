// The Needs review list as a live hook. Shared by the Needs review screen and the dashboard tile.
import { useMemo } from 'react';
import { db } from '@/data/db';
import { byId, useLiveQuery, useProducts, useStock } from '@/data/hooks';
import { reviewItems, type ReviewItem } from '../sales/helpers';

export function useReviewItems(): ReviewItem[] | undefined {
  const products = useProducts();
  const stock = useStock();
  const data = useLiveQuery(async () => ({ sales: await db.sales.toArray(), outbox: await db.outbox.filter((r) => r.syncedAt === null && !!r.error).toArray() }), []);
  const pmap = useMemo(() => byId(products), [products]);
  return useMemo(() => (data ? reviewItems(data.sales, stock, pmap, data.outbox) : undefined), [data, stock, pmap]);
}

/** How many items need review (undefined while loading). */
export const useReviewCount = (): number | undefined => useReviewItems()?.length;
