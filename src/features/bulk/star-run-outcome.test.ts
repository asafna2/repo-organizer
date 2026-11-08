import { describe, expect, it } from 'vitest';
import { plain } from '../../../tests/support/ui';
import type { UndoEntry } from '@/shared/db/undo-types';
import { en } from '@/shared/i18n/en';
import { createTranslator } from '@/shared/i18n/translate';
import { err, ok } from '@/shared/result';
import type { BulkOutcome } from './UndoStatus';
import { outcomeOfRun } from './star-run-outcome';
import type { RestarReport, UnstarReport } from './unstar-runner';

// Phase 6 UI review M1: the status after a run on GitHub says what happened. A run that stopped,
// was cancelled, failed or could not record a change is not "nothing changed", and an undo that
// left its entry keeps the Undo action while the entry is still there.

const t = createTranslator('en');

const UNSTAR: UnstarReport = {
  entryId: null,
  done: [],
  unrecorded: [],
  notStarred: [],
  failed: [],
  notAttempted: [],
  stoppedBy: null,
  cancelled: false,
};

const RESTAR: RestarReport = {
  restarred: [],
  unrecorded: [],
  failed: [],
  stale: [],
  notAttempted: [],
  stoppedBy: null,
  cancelled: false,
};

function entry(count: number): UndoEntry {
  return {
    id: 'entry-1',
    createdAt: '2026-11-03T12:00:00.000Z',
    label: { action: 'unstar', count, name: null, target: null },
  };
}

function texts(outcome: BulkOutcome): readonly string[] {
  return outcome.kind === 'ran' ? outcome.lines.map((line) => plain(line.text)) : [];
}

const FAILURE = {
  repoId: 2,
  fullName: 'example-user/repo-2',
  failure: { messageKey: 'errors.bulk.unstarFailed' as const, params: { status: 422 } },
};

describe('the status after an unstar', () => {
  it('offers Undo when every repository was unstarred', () => {
    const outcome = outcomeOfRun(ok({ ...UNSTAR, entryId: 'entry-1', done: [1, 2] }), {
      t,
      locale: 'en',
      entry: entry(2),
    });
    expect(outcome).toEqual({
      kind: 'applied',
      entryId: 'entry-1',
      label: { action: 'unstar', count: 2, name: null, target: null },
    });
  });

  it('says nothing changed only when every repository was already not starred', () => {
    const outcome = outcomeOfRun(ok({ ...UNSTAR, notStarred: [1, 2] }), {
      t,
      locale: 'en',
      entry: null,
    });
    expect(outcome).toEqual({ kind: 'nothing' });
  });

  it('says why a run stopped before its first write, with no Undo', () => {
    const stopped = {
      ...UNSTAR,
      notAttempted: [1, 2],
      stoppedBy: { messageKey: 'errors.saved.network' as const },
    };
    const outcome = outcomeOfRun(ok(stopped), { t, locale: 'en', entry: null });
    expect(outcome.kind).toBe('ran');
    expect(texts(outcome)).toEqual([
      en['bulk.ran.noneUnstarred'],
      '2 were not tried.',
      `Stopped: ${en['errors.saved.network']}`,
    ]);
    expect(outcome.kind === 'ran' ? outcome.undo : 'missing').toBeNull();
  });

  it('says a cancel before the first write changed nothing on GitHub', () => {
    const outcome = outcomeOfRun(ok({ ...UNSTAR, notAttempted: [1, 2], cancelled: true }), {
      t,
      locale: 'en',
      entry: null,
    });
    expect(texts(outcome)).toEqual([
      en['bulk.ran.noneUnstarred'],
      '2 were not tried.',
      en['bulk.report.cancelled'],
    ]);
  });

  it('never says nothing changed when a write went through but was not recorded', () => {
    const unrecorded = {
      ...UNSTAR,
      unrecorded: [1],
      notAttempted: [2],
      stoppedBy: { messageKey: 'errors.userData.storage' as const },
    };
    const outcome = outcomeOfRun(ok(unrecorded), { t, locale: 'en', entry: null });
    expect(texts(outcome)).toEqual([
      'Unstarred 1 of 2 repositories on GitHub.',
      '1 of them is not recorded in this browser and is outside Undo.',
      '1 was not tried.',
      `Stopped: ${en['errors.userData.storage']}`,
    ]);
  });

  it('counts a cancelled or partly failed run, and keeps its Undo', () => {
    const partial = {
      ...UNSTAR,
      entryId: 'entry-1',
      done: [1],
      failed: [FAILURE],
      notAttempted: [3],
      cancelled: true,
    };
    const outcome = outcomeOfRun(ok(partial), { t, locale: 'en', entry: entry(1) });
    expect(texts(outcome)).toEqual([
      'Unstarred 1 of 3 repositories on GitHub.',
      '1 could not be changed.',
      '1 was not tried.',
      en['bulk.report.cancelled'],
    ]);
    expect(outcome.kind === 'ran' ? outcome.undo : null).toEqual({
      entryId: 'entry-1',
      label: entry(1).label,
    });
  });
});

describe('the status after the undo of an unstar', () => {
  it('says what came back when every repository was starred again', () => {
    const outcome = outcomeOfRun(ok({ ...RESTAR, restarred: [1, 2], stale: [3] }), {
      t,
      locale: 'en',
      entry: null,
    });
    expect(outcome).toEqual({ kind: 'undone', restored: 2, stale: 1 });
  });

  it('keeps Undo when it stopped at the first write, and says why', () => {
    const stopped = {
      ...RESTAR,
      notAttempted: [1, 2],
      stoppedBy: { messageKey: 'errors.saved.network' as const },
    };
    const outcome = outcomeOfRun(ok(stopped), { t, locale: 'en', entry: entry(2) });
    expect(texts(outcome)).toEqual([
      en['bulk.ran.noneRestarred'],
      '2 were not tried.',
      `Stopped: ${en['errors.saved.network']}`,
    ]);
    expect(outcome.kind === 'ran' ? outcome.undo?.entryId : null).toBe('entry-1');
  });

  it('counts a cancelled undo and keeps Undo for the rest', () => {
    const cancelled = { ...RESTAR, restarred: [1], notAttempted: [2, 3], cancelled: true };
    const outcome = outcomeOfRun(ok(cancelled), { t, locale: 'en', entry: entry(2) });
    expect(texts(outcome)).toEqual([
      'Starred 1 of 3 repositories again.',
      '2 were not tried.',
      en['bulk.report.cancelled'],
    ]);
    expect(outcome.kind === 'ran' ? outcome.undo?.entryId : null).toBe('entry-1');
  });

  it('says a repository starred again but not recorded is still in Undo', () => {
    const unrecorded = {
      ...RESTAR,
      restarred: [1],
      unrecorded: [2],
      stoppedBy: { messageKey: 'errors.userData.storage' as const },
    };
    const outcome = outcomeOfRun(ok(unrecorded), { t, locale: 'en', entry: entry(1) });
    expect(texts(outcome)).toEqual([
      'Starred 2 of 2 repositories again.',
      '1 of them is starred on GitHub but not yet recorded here: Undo records it.',
      `Stopped: ${en['errors.userData.storage']}`,
    ]);
    expect(outcome.kind === 'ran' ? outcome.undo?.entryId : null).toBe('entry-1');
  });

  it('keeps Undo when the undo was refused before it began', () => {
    const outcome = outcomeOfRun(err({ code: 'busy', messageKey: 'errors.bulk.busy' }), {
      t,
      locale: 'en',
      entry: entry(2),
    });
    expect(texts(outcome)).toEqual([en['errors.bulk.busy']]);
    expect(outcome.kind === 'ran' ? outcome.undo?.entryId : null).toBe('entry-1');
  });

  it('is an error without Undo when the entry is gone', () => {
    const outcome = outcomeOfRun(err({ code: 'gone', messageKey: 'errors.bulk.undoGone' }), {
      t,
      locale: 'en',
      entry: null,
    });
    expect(outcome).toEqual({ kind: 'error', message: en['errors.bulk.undoGone'] });
  });
});
