// The sync data of this device (PRD 3.7). Not built yet.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { DeviceSeen, SyncData } from './sync-data';

export const readLocalSyncData: (
  db: RepoOrganizerDb,
  devices: Readonly<Record<string, DeviceSeen>>,
) => Promise<SyncData> = () => Promise.reject(new Error('Not built yet.'));
