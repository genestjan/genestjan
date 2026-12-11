import { describe, it, expect, beforeEach } from 'vitest';
import { db, useTestDb } from './db';
import { appendJobPhotos } from './myjobsActions';

let n = 0;
beforeEach(() => useTestDb('myjobs' + n++));

describe('appendJobPhotos', () => {
  it('keeps photos added at the same time and queues one sync entry each', async () => {
    await db.workOrders.add({ id: 'j1', photos: ['a'] } as never);
    await Promise.all([appendJobPhotos('j1', ['b']), appendJobPhotos('j1', ['c', 'd'])]);
    const wo = await db.workOrders.get('j1');
    expect([...wo!.photos].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect((await db.outbox.toArray()).filter((o) => o.action === 'update_job').length).toBe(2);
  });
  it('refuses a job that does not exist', async () => {
    await expect(appendJobPhotos('nope', ['x'])).rejects.toThrow('Job not found');
    expect(await db.outbox.count()).toBe(0);
  });
});
