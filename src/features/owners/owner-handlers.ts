// The background's answers to the owner page messages (T7.21, FR-19, PRD 3.2, 3.10). The list of
// an owner's repositories comes from the API through the stored token (owner-repos-api.ts), one
// page of at most 100 rows per message: for an extension page (T7.23: the picker lives in the
// dashboard), or for the content script only on that owner's page, never the viewer's profile. A row carries only what the picker shows, marked when the repository is
// already starred or saved, so the picker can disable it, and the answer says whether the token
// may star (T7.23: without Starring write every row is saved only, D45). The import itself
// (owner/import, owner/importStatus, owner/undoImport) is answered by import-handlers.ts.
import { storedCanWriteStars, storedProfileLogin } from '@/features/corpus/sync-account';
import { storedTokenClient } from '@/features/corpus/sync-clients';
import { GitHubHttpError } from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { createOwnerTypeCache, listOwnerRepos } from '@/features/github-api/owner-repos-api';
import { isSenderOwnerPage } from '@/features/inject/sender-page';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields } from '@/shared/db/types';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';

export interface OwnerHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The REST client of the stored token, or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars?: () => Promise<boolean>;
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
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  const canWriteStars = deps.canWriteStars ?? storedCanWriteStars;
  // Security review M3: the type of an owner is asked once an hour, not on every page.
  const ownerTypes = createOwnerTypeCache();
  return {
    'owner/listRepos': async ({ login, page }, { sender, senderKind }) => {
      const fromPage = senderKind === 'github-content';
      if (fromPage && !isSenderOwnerPage(sender, login, await viewerLogin())) {
        return err('errors.ownerImport.notOwnerPage');
      }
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
