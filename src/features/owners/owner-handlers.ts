// The background's answers to the owner page messages (T7.21, FR-19, PRD 3.2, 3.10). The list of
// an owner's repositories comes from the API through the stored token (owner-repos-api.ts), one
// page of at most 100 rows per message, for an extension page only (T7.23: the picker lives in the
// dashboard; UI security review L-5: no github.com page lists). A row carries only what the picker
// shows, marked when the repository is already starred or saved, so the picker can disable it,
// and the answer says whether the token may star (T7.23: without Starring write every row is saved
// only, D45). The import itself (owner/import, owner/importStatus, owner/undoImport) is answered
// by import-handlers.ts.
import { storedCanWriteStars, storedProfileLogin } from '@/features/corpus/sync-account';
import { ownerOfPageUrl } from '@/features/inject/page-detect';
import { storedTokenClient } from '@/features/corpus/sync-clients';
import { GitHubHttpError } from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { createOwnerTypeCache, listOwnerRepos } from '@/features/github-api/owner-repos-api';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields } from '@/shared/db/types';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { countOwnerLibrary, publicRepoCount } from './owner-count';

export interface OwnerHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The REST client of the stored token, or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars?: () => Promise<boolean>;
  /** The login of the stored auth.profile, or null: tells the viewer's own profile apart. */
  readonly viewerLogin?: () => Promise<string | null>;
}

async function rowsOf(
  db: RepoOrganizerDb,
  items: readonly GitHubRepoFields[],
): Promise<readonly OwnerRepoRow[]> {
  const ids = items.map((item) => item.id);
  const [rows, saved] = await Promise.all([db.repos.bulkGet(ids), db.savedRepos.bulkGet(ids)]);
  return items.map((item, index) => {
    const row = rows[index];
    const save = saved[index];
    const starred = row?.status === 'active' && row.sources.starred;
    const isSaved = save !== undefined && isLive(save);
    return {
      id: item.id,
      name: item.fullName.slice(item.fullName.indexOf('/') + 1),
      description: item.description,
      isFork: item.isFork,
      isArchived: item.isArchived,
      state: starred ? 'starred' : isSaved ? 'saved' : 'new',
    };
  });
}

export function createOwnerHandlers(
  deps: OwnerHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const rest = deps.rest ?? storedTokenClient;
  const canWriteStars = deps.canWriteStars ?? storedCanWriteStars;
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  // Security review M3: the type of an owner is asked once an hour, not on every page.
  const ownerTypes = createOwnerTypeCache();
  return {
    // Round 3, D56: "In your library: N of M", for the owner page of that login only.
    'owner/libraryCount': async ({ login }, { sender }) => {
      const owner = ownerOfPageUrl(sender.url, await viewerLogin());
      if (owner === null || owner.toLowerCase() !== login.toLowerCase()) {
        return err('errors.inject.otherPage');
      }
      const [inLibrary, publicRepos] = await Promise.all([
        countOwnerLibrary(db, login),
        rest().then((client) => publicRepoCount(client, login, ownerTypes)),
      ]);
      return ok({ inLibrary, publicRepos });
    },
    // UI security review L-5: extension pages only (the protocol refuses every github.com page).
    'owner/listRepos': async ({ login, page }) => {
      const client = await rest();
      if (client === null) {
        return err('errors.sync.noToken');
      }
      const listed = await listOwnerRepos(client, login, page, ownerTypes);
      if (!listed.success) {
        const missing = listed.error instanceof GitHubHttpError && listed.error.status === 404;
        return err(missing ? 'errors.ownerImport.notFound' : listed.error.messageKey);
      }
      return ok({
        ownerType: listed.data.owner.type,
        rows: await rowsOf(db, listed.data.items),
        hasNext: listed.data.hasNext,
        skipped: listed.data.invalid,
        canWriteStars: await canWriteStars(),
      });
    },
  };
}
