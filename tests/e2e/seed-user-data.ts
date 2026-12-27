// The folders, tags, note and links of a repository of the mock library, written straight into the
// extension's database from its service worker, as the dashboard would have saved them, so a spec
// can measure the panel's head with a full summary (D59, security review R5-L4) or open the popup's
// read-only note and links. Tag names must differ between calls: the tags table keeps their lower
// case unique.
import type { Worker } from '@playwright/test';

export interface SeededLink {
  readonly url: string;
  readonly title: string;
}

export interface Organized {
  readonly fullName: string;
  readonly folders: readonly string[];
  readonly tags: readonly string[];
  readonly note: string | null;
  /** The repository's links, in this order. */
  readonly links?: readonly SeededLink[];
}

/** Writes `organized` for its repository; throws when the repository is not in the database. */
export async function seedOrganized(worker: Worker, organized: Organized): Promise<void> {
  const result = await worker.evaluate(async ({ fullName, folders, tags, note, links }) => {
    const settled = (request: IDBRequest | IDBTransaction, done: string) =>
      new Promise<unknown>((resolve, reject) => {
        request.addEventListener(done, () => {
          resolve('result' in request ? request.result : undefined);
        });
        request.addEventListener('error', () => {
          reject(new Error('IndexedDB refused the seed.'));
        });
      });
    const db = (await settled(indexedDB.open('repo-organizer'), 'success')) as IDBDatabase;
    const lookup = db.transaction(['repos'], 'readonly').objectStore('repos').index('fullName');
    const row = (await settled(lookup.get(fullName), 'success')) as { id: number } | undefined;
    if (row === undefined) {
      db.close();
      return `no repository ${fullName}`;
    }
    const stamp = new Date().toISOString();
    const meta = { updatedAt: stamp, deletedAt: null, deviceId: 'device-e2e' };
    const stores = ['folders', 'folderItems', 'tags', 'repoTags', 'notes', 'links'];
    const write = db.transaction(stores, 'readwrite');
    folders.forEach((name, index) => {
      const id = `e2e-folder-${String(row.id)}-${String(index)}`;
      const folder = { id, parentId: null, name, description: null, githubList: null };
      write.objectStore('folders').put({ ...folder, position: 1024 * (index + 1), ...meta });
      write.objectStore('folderItems').put({ folderId: id, repoId: row.id, ...meta });
    });
    tags.forEach((name, index) => {
      const id = `e2e-tag-${String(row.id)}-${String(index)}`;
      const tag = { id, name, normalized: name.toLowerCase(), color: null };
      write.objectStore('tags').put({ ...tag, ...meta });
      write.objectStore('repoTags').put({ repoId: row.id, tagId: id, origin: 'manual', ...meta });
    });
    if (note !== null) {
      write.objectStore('notes').put({ repoId: row.id, body: note, ...meta });
    }
    (links ?? []).forEach(({ url, title }, index) => {
      const id = `e2e-link-${String(row.id)}-${String(index)}`;
      const owner = { id, repoId: row.id, folderId: null };
      const place = { position: 1024 * (index + 1), createdAt: stamp };
      write.objectStore('links').put({ ...owner, url, title, ...place, ...meta });
    });
    await settled(write, 'complete');
    db.close();
    return 'seeded';
  }, organized);
  if (result !== 'seeded') {
    throw new Error(`The seed failed: ${result}.`);
  }
}

/** Puts a tag an earlier seed made on one more repository (each seed makes its tags anew). */
export async function seedTagging(
  worker: Worker,
  fullName: string,
  tagName: string,
): Promise<void> {
  const result = await worker.evaluate(
    async ({ repoName, normalized }) => {
      const settled = (request: IDBRequest | IDBTransaction, done: string) =>
        new Promise<unknown>((resolve, reject) => {
          request.addEventListener(done, () => {
            resolve('result' in request ? request.result : undefined);
          });
          request.addEventListener('error', () => {
            reject(new Error('IndexedDB refused the seed.'));
          });
        });
      const db = (await settled(indexedDB.open('repo-organizer'), 'success')) as IDBDatabase;
      const read = db.transaction(['repos', 'tags'], 'readonly');
      const repoRequest = read.objectStore('repos').index('fullName').get(repoName);
      const tagRequest = read.objectStore('tags').index('normalized').get(normalized);
      const row = (await settled(repoRequest, 'success')) as { id: number } | undefined;
      const tag = (await settled(tagRequest, 'success')) as { id: string } | undefined;
      if (row === undefined || tag === undefined) {
        db.close();
        return `no repository ${repoName} or no tag ${normalized}`;
      }
      const meta = { updatedAt: new Date().toISOString(), deletedAt: null, deviceId: 'device-e2e' };
      const write = db.transaction(['repoTags'], 'readwrite');
      write
        .objectStore('repoTags')
        .put({ repoId: row.id, tagId: tag.id, origin: 'manual', ...meta });
      await settled(write, 'complete');
      db.close();
      return 'seeded';
    },
    { repoName: fullName, normalized: tagName.toLowerCase() },
  );
  if (result !== 'seeded') {
    throw new Error(`The seed failed: ${result}.`);
  }
}
