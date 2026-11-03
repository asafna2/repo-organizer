import type { RepoOrganizerDb } from '@/shared/db/db';

export function loadDeviceId(
  db: RepoOrganizerDb,
  newId: () => string = () => crypto.randomUUID(),
): Promise<string> {
  return Promise.reject(new Error(`not implemented: ${typeof db} ${typeof newId}`));
}
