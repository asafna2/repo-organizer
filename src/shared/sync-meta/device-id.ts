// The device id of SyncMeta (PRD 3.3, 3.7): a random id made once per browser profile and kept in
// the `meta` table. Gist sync breaks last-write-wins ties with it and tracks which devices have
// synced. Reading and creating run in one transaction, so two contexts that start together (the
// dashboard and the background) end up with the same id.
import type { RepoOrganizerDb } from '@/shared/db/db';
import { metaEntrySchema } from '@/shared/db/schema';

export function loadDeviceId(
  db: RepoOrganizerDb,
  newId: () => string = () => crypto.randomUUID(),
): Promise<string> {
  return db.transaction('rw', db.meta, async () => {
    const stored = metaEntrySchema.safeParse(await db.meta.get('deviceId'));
    if (stored.success && stored.data.key === 'deviceId') {
      return stored.data.value;
    }
    const value = newId();
    await db.meta.put({ key: 'deviceId', value });
    return value;
  });
}
