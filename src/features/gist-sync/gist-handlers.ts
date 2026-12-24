// Phase 8 (FR-13, PRD 3.2, 3.7; fix round): the background's Gist sync messages
// (protocol-gist.ts), for extension pages only. Every answer carries the state the settings screen
// shows: whether the sync is on, the gist's page (on gist.github.com only, security review L4),
// the last success and error (i18n keys), the size guard, the notices (repairs, clamped dates,
// other sync gists), what the mass-deletion guard stopped, and how many conflict copies wait.
// Enabling, disabling, "Sync now", the confirmation of a mass deletion and deleting the gist go
// through the scheduler's lock (gist-scheduler.ts), so they never overlap a scheduled run. The
// conflict copies come with the current note and the repository's name (from this device's
// `repos` row or saved record) and end through the conflict store (note-conflicts-store.ts). The
// sync backups are listed without their files, and one is restored under the lock with the sync
// turned off first (gist-restore.ts). The look for the backup of the restore screens
// (backup-probe.ts, D62) answers counts only, with the gist's page kept to gist.github.com; their
// restore of the backup gist (review F1) goes through the scheduler's lock too.
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import {
  CONFLICTS_PAGE_LIMIT,
  GIST_PAGE,
  type BackupProbeView,
  type GistStatusView,
  type NoteConflictView,
} from '@/shared/messaging/protocol-gist';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok, type Result } from '@/shared/result';
import type { BackupProbe } from './backup-probe';
import type { ScheduledOutcome, ScheduledRestore } from './gist-scheduler';
import { loadGistState, updateGistState } from './gist-state-store';
import { listSyncBackups } from './gist-restore';
import { allowMassDeletion } from './gist-sync';
import { createNoteConflictStore } from './note-conflicts-store';

export interface GistControl {
  readonly runNow: () => Promise<ScheduledOutcome>;
  readonly enable: () => Promise<ScheduledOutcome>;
  readonly disable: () => Promise<void>;
  /** Deletes the gist on GitHub and turns the sync off; a message key when it cannot. */
  readonly deleteGist: () => Promise<Result<void, MessageKey>>;
  /** Turns the sync off and restores one sync backup (gist-restore.ts). */
  readonly restoreBackup: (id: string) => Promise<Result<void, MessageKey>>;
  /** The read-only look for the backup gist with the stored token (backup-probe.ts). */
  readonly findBackup: () => Promise<Result<BackupProbe, MessageKey>>;
  /** Takes the backup gist in on a device without data (gist-enable.ts), under the lock. */
  readonly restore: () => Promise<ScheduledRestore>;
}

export interface GistHandlerDeps {
  readonly control: GistControl;
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
}

/** A gist page on gist.github.com, or null (security review L4). */
function gistPage(url: string | null): string | null {
  return url !== null && GIST_PAGE.test(url) ? url : null;
}

function probeView(probe: BackupProbe): BackupProbeView {
  const { backup } = probe;
  return {
    ...probe,
    backup: backup === null ? null : { ...backup, gistUrl: gistPage(backup.gistUrl) },
  };
}

async function foundBackup(control: GistControl): Promise<Result<BackupProbeView, MessageKey>> {
  const probed = await control.findBackup();
  return probed.success ? ok(probeView(probed.data)) : probed;
}

async function statusOf(db: RepoOrganizerDb): Promise<GistStatusView> {
  const state = await loadGistState(db);
  const url = state.htmlUrl;
  return {
    enabled: state.enabled,
    phase: state.phase,
    gistUrl: state.enabled ? gistPage(url) : null,
    lastSyncedAt: state.lastSyncedAt,
    lastAttemptAt: state.lastAttemptAt,
    lastError: state.lastError,
    nearLimit: state.nearLimit,
    repairNotice: state.repairNotice,
    skippedRecords: state.skippedRecords,
    clampedRecords: state.clampedRecords,
    waitingNotes: state.waitingNotes,
    waitingNoteCount: state.waitingNoteCount,
    unwritableNotes: state.unwritableNotes,
    duplicateGists: state.duplicateGists,
    massDelete: state.massDelete,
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

/**
 * Runs with a confirmation of a stopped deletion (re-review N3, N9); when no run used it (busy,
 * off, or the enable stopped before its first run), it must not wait for a later automatic one.
 */
async function confirmedRun(
  db: RepoOrganizerDb,
  run: () => Promise<ScheduledOutcome>,
  confirmed: boolean,
): Promise<ScheduledOutcome> {
  const outcome = await run();
  if (confirmed) {
    await updateGistState(db, (state) => ({ ...state, allowMassDeleteToken: null }));
  }
  return outcome;
}

async function withStatus(
  db: RepoOrganizerDb,
  done: Result<void, MessageKey>,
): Promise<Result<{ readonly status: GistStatusView }, MessageKey>> {
  return done.success ? ok({ status: await statusOf(db) }) : done;
}

export function createGistHandlers(deps: GistHandlerDeps): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const { control } = deps;
  const withOutcome = async <T>(run: () => Promise<T>) => {
    const outcome = await run();
    return ok({ outcome, status: await statusOf(db) });
  };
  return {
    'gist/status': async () => ok({ status: await statusOf(db) }),
    'gist/enable': async (request) => {
      const token = request.confirmMassDelete;
      if (token !== undefined && !(await allowMassDeletion(db, token))) {
        return err('errors.gist.confirmChanged');
      }
      return withOutcome(() => confirmedRun(db, control.enable, token !== undefined));
    },
    'gist/disable': async () => {
      await control.disable();
      return ok({ status: await statusOf(db) });
    },
    'gist/syncNow': () => withOutcome(control.runNow),
    'gist/confirmMassDelete': async ({ token }) => {
      if ((await loadGistState(db)).massDelete === null) {
        return err('errors.gist.nothingToConfirm');
      }
      return (await allowMassDeletion(db, token))
        ? withOutcome(() => confirmedRun(db, control.runNow, true))
        : err('errors.gist.confirmChanged');
    },
    'gist/deleteGist': async () => withStatus(db, await control.deleteGist()),
    'gist/listBackups': async () => ok({ backups: await listSyncBackups(db) }),
    'gist/restoreBackup': async ({ id }) => withStatus(db, await control.restoreBackup(id)),
    'gist/findBackup': () => foundBackup(control),
    'gist/restore': () => withOutcome(control.restore),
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
