// Workshop actions for the My Jobs screen.
import { db } from './db';
import { nowISO } from '@/domain/util';
import type { ID } from '@/domain/types';

/**
 * Add photos to a job without rewriting from a stale copy: the photo list is read and changed inside one write,
 * so two photos taken close together are both kept. Queues the same `update_job` sync entry as `updateJob`.
 */
export async function appendJobPhotos(id: ID, photos: string[]) {
  if (!photos.length) return;
  await db.transaction('rw', db.workOrders, db.outbox, async () => {
    let all: string[] | null = null;
    await db.workOrders.where('id').equals(id).modify((wo) => {
      wo.photos = [...(wo.photos ?? []), ...photos];
      all = wo.photos;
    });
    if (!all) throw new Error('Job not found');
    await db.outbox.add({ action: 'update_job', payload: { id, photos: all }, createdAt: nowISO(), syncedAt: null, error: null });
  });
}
