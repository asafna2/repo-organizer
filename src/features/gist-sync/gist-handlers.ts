// Phase 8 (FR-13, PRD 3.2, 3.7): the background's Gist sync messages (protocol-gist.ts), for
// extension pages only. Every answer carries the state the settings screen shows: whether the
// sync is on, the gist's page, the last success and error (i18n keys), the size guard, the
// repair notice and how many conflict copies wait. Enabling, disabling and "Sync now" go through
// the scheduler's lock (gist-scheduler.ts), so they never overlap a scheduled run. The conflict
// copies come with the current note and the repository's name (from this device's `repos` row
// or saved record) and end through the conflict store (note-conflicts-store.ts).
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import {
  CONFLICTS_PAGE_LIMIT,
  type GistStatusView,
  type NoteConflictView,
} from '@/shared/messaging/protocol-gist';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import type { ScheduledOutcome } from './gist-scheduler';
import { loadGistState, updateGistState } from './gist-state-store';
import { createNoteConflictStore } from './note-conflicts-store';

export interface GistControl {
  readonly runNow: () => Promise<ScheduledOutcome>;
  readonly enable: () => Promise<ScheduledOutcome>;
  readonly disable: () => Promise<void>;
}

export interface GistHandlerDeps {
  readonly control: GistControl;
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
}

async function statusOf(db: RepoOrganizerDb): Promise<GistStatusView> {
  const state = await loadGistState(db);
  return {
    enabled: state.enabled,
    phase: state.phase,
    gistUrl: state.enabled ? state.htmlUrl : null,
    lastSyncedAt: state.lastSyncedAt,
    lastAttemptAt: state.lastAttemptAt,
    lastError: state.lastError,
    nearLimit: state.nearLimit,
    repairNotice: state.repairNotice,
    skippedRecords: state.skippedRecords,
    conflicts: await db.noteConflicts.count(),
  };
}

async function conflictViews(db: RepoOrganizerDb): Promise<readonly NoteConflictView[]> {
  const conflicts = (await createNoteConflictStore(db).list()).slice(0, CONFLICTS_PAGE_LIMIT);
  const ids = [...new Set(conflicts.map((conflict) => conflict.repoId))];
  const rows = await db.repos.bulkGet(ids);
  const saved = await db.savedRepos.bulkGet(ids);
  const notes = await db.notes.bulkGet(ids);
  const at = (id: number) => ids.indexOf(id);
  return conflicts.map((conflict) => {
    const index = at(conflict.repoId);
    const current = notes[index];
    return {
      ...conflict,
      fullName: rows[index]?.fullName ?? saved[index]?.fullName ?? null,
      currentBody: current === undefined || current.deletedAt !== null ? null : current.body,
    };
  });
}

export function createGistHandlers(deps: GistHandlerDeps): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const { control } = deps;
  return {
    'gist/status': async () => ok({ status: await statusOf(db) }),
    'gist/enable': async () => {
      const outcome = await control.enable();
      return ok({ outcome, status: await statusOf(db) });
    },
    'gist/disable': async () => {
      await control.disable();
      return ok({ status: await statusOf(db) });
    },
    'gist/syncNow': async () => {
      const outcome = await control.runNow();
      return ok({ outcome, status: await statusOf(db) });
    },
    'gist/dismissNotice': async () => {
      await updateGistState(db, (state) => ({ ...state, repairNotice: null }));
      return ok({ status: await statusOf(db) });
    },
    'gist/conflicts': async () =>
      ok({ conflicts: await conflictViews(db), total: await db.noteConflicts.count() }),
    'gist/resolveConflict': async ({ id, choice }) => {
      const store = createNoteConflictStore(db, deps.storeDeps);
      const resolved = await store.resolve(id, choice);
      return resolved.success
        ? ok({ remaining: await store.count() })
        : err(resolved.error.messageKey);
    },
  };
}
