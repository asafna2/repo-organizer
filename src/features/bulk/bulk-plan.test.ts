import { describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import type { FollowUp, Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { planBulk } from './bulk-plan';
import {
  BULK_WARNING_KEYS,
  type BulkAction,
  type BulkPlan,
  type PlanContext,
  type PlanTarget,
} from './bulk-types';

// T6.04: the bulk plan is a pure function from the action, the selected repositories and the
// vocabulary to the preview: what each step changes, what is already so (no-ops), and what the
// preview must warn about. Nothing is written here.

const META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };
const DUE = Date.parse('2026-11-10T07:00:00.000Z');

function tag(id: string, name: string, deletedAt: string | null = null): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...META, deletedAt };
}

function openFollowUp(repoId: number, dueAt: string, reason: string | null = null): FollowUp {
  return {
    repoId,
    dueAt,
    snoozedUntil: null,
    nextFireAt: dueAt,
    reason,
    status: 'open',
    lastNotifiedAt: null,
    ...META,
  };
}

function target(id: number, overrides: Partial<PlanTarget> = {}): PlanTarget {
  return {
    id,
    fullName: `example-org/repo-${String(id)}`,
    nodeId: `R_${String(id)}`,
    status: 'active',
    sources: { starred: true, owned: false, saved: false },
    tagIds: [],
    folderIds: [],
    followUp: null,
    listIds: [],
    ...overrides,
  };
}

const CONTEXT: PlanContext = {
  tags: [tag('tag-react', 'React'), tag('tag-old', 'Old', META.updatedAt)],
  folders: [folderFixture('folder-1', { name: 'Research' })],
  canWriteStars: true,
};

function plan(action: BulkAction, targets: readonly PlanTarget[], context = CONTEXT): BulkPlan {
  const result = planBulk(action, targets, context);
  if (!result.success) {
    throw new Error(`Expected a plan, got ${result.error.code}.`);
  }
  return result.data;
}

function errorOf(action: BulkAction, targets: readonly PlanTarget[], context = CONTEXT) {
  const result = planBulk(action, targets, context);
  return result.success ? null : result.error.code;
}

function changedIds(result: BulkPlan): readonly number[] {
  return result.steps.flatMap((step) => step.changes.map((change) => change.repoId));
}

describe('planBulk: tags', () => {
  it('adds an existing tag to the repositories that lack it, and reports the rest', () => {
    const result = plan({ kind: 'addTag', tag: { id: 'tag-react' } }, [
      target(1),
      target(2, { tagIds: ['tag-react'] }),
    ]);

    expect(result).toEqual({
      action: 'addTag',
      steps: [
        {
          action: {
            kind: 'addTag',
            tag: { kind: 'existing', id: 'tag-react', name: 'React' },
            origin: 'manual',
          },
          changes: [{ repoId: 1, fullName: 'example-org/repo-1' }],
          noOps: [{ repoId: 2, reason: 'has-tag' }],
        },
      ],
      warnings: [],
      changeCount: 1,
      noOpCount: 1,
      name: 'React',
    });
  });

  it('adds a tag by name: a new one is created, and the preview says so', () => {
    const result = plan({ kind: 'addTag', tag: { name: '  Machine  Learning ' } }, [target(1)]);

    expect(result.steps[0]?.action).toEqual({
      kind: 'addTag',
      tag: { kind: 'new', name: 'Machine Learning', normalized: 'machine learning' },
      origin: 'manual',
    });
    expect(result.warnings).toEqual([{ code: 'creates-tag', count: 1 }]);
    expect(result.name).toBe('Machine Learning');
  });

  it('uses the live tag of a typed name in any spelling', () => {
    const result = plan({ kind: 'addTag', tag: { name: 'react' } }, [
      target(1, { tagIds: ['tag-react'] }),
    ]);

    expect(result.steps[0]?.action).toMatchObject({ tag: { kind: 'existing', id: 'tag-react' } });
    expect(result.changeCount).toBe(0);
    expect(result.warnings).toEqual([]);
  });

  it('refuses an unknown or deleted tag id, and a name that is not a tag name', () => {
    expect(errorOf({ kind: 'addTag', tag: { id: 'tag-missing' } }, [target(1)])).toBe(
      'tag-not-found',
    );
    expect(errorOf({ kind: 'addTag', tag: { id: 'tag-old' } }, [target(1)])).toBe('tag-not-found');
    expect(errorOf({ kind: 'addTag', tag: { name: '   ' } }, [target(1)])).toBe('invalid-tag-name');
    expect(errorOf({ kind: 'removeTag', tagId: 'tag-old' }, [target(1)])).toBe('tag-not-found');
  });

  it('removes a tag only where it is', () => {
    const result = plan({ kind: 'removeTag', tagId: 'tag-react' }, [
      target(1, { tagIds: ['tag-react'] }),
      target(2),
    ]);

    expect(changedIds(result)).toEqual([1]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 2, reason: 'lacks-tag' }]);
    expect(result.name).toBe('React');
  });
});

describe('planBulk: folders', () => {
  it('adds to a live folder the repositories that are not in it', () => {
    const result = plan({ kind: 'addFolder', folderId: 'folder-1' }, [
      target(1, { folderIds: ['folder-1'] }),
      target(2),
    ]);

    expect(changedIds(result)).toEqual([2]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 1, reason: 'in-folder' }]);
    expect(result.name).toBe('Research');
  });

  it('removes from a folder only the repositories that are in it', () => {
    const result = plan({ kind: 'removeFolder', folderId: 'folder-1' }, [
      target(1, { folderIds: ['folder-1'] }),
      target(2),
    ]);

    expect(changedIds(result)).toEqual([1]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 2, reason: 'not-in-folder' }]);
  });

  it('refuses a folder that does not exist or was deleted', () => {
    const deleted = {
      ...CONTEXT,
      folders: [folderFixture('folder-1', { deletedAt: META.updatedAt })],
    };

    expect(errorOf({ kind: 'addFolder', folderId: 'folder-9' }, [target(1)])).toBe(
      'folder-not-found',
    );
    expect(errorOf({ kind: 'removeFolder', folderId: 'folder-1' }, [target(1)], deleted)).toBe(
      'folder-not-found',
    );
  });
});

describe('planBulk: follow-up dates', () => {
  it('sets the date, in canonical form and with a trimmed reason, where it differs', () => {
    const due = new Date(DUE).toISOString();
    const result = plan({ kind: 'setFollowUp', dueAt: DUE, reason: '  read the docs ' }, [
      target(1),
      target(2, { followUp: openFollowUp(2, due, 'read the docs') }),
      target(3, { followUp: openFollowUp(3, due, null) }),
    ]);

    expect(result.steps[0]?.action).toEqual({
      kind: 'setFollowUp',
      dueAt: '2026-11-10T07:00:00.000Z',
      reason: 'read the docs',
    });
    expect(changedIds(result)).toEqual([1, 3]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 2, reason: 'same-follow-up' }]);
  });

  it('refuses a date that is not an instant and a reason over 280 characters', () => {
    expect(errorOf({ kind: 'setFollowUp', dueAt: Number.NaN }, [target(1)])).toBe('invalid-date');
    expect(errorOf({ kind: 'setFollowUp', dueAt: DUE, reason: 'r'.repeat(281) }, [target(1)])).toBe(
      'reason-too-long',
    );
  });

  it('clears the open follow-ups and leaves the rest', () => {
    const due = new Date(DUE).toISOString();
    const result = plan({ kind: 'clearFollowUp' }, [
      target(1, { followUp: openFollowUp(1, due) }),
      target(2),
    ]);

    expect(changedIds(result)).toEqual([1]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 2, reason: 'no-follow-up' }]);
  });
});

describe('planBulk: saved in the extension (FR-19)', () => {
  const saved = { starred: false, owned: false, saved: true };
  const unsourced = { starred: false, owned: false, saved: false };

  it('saves only repositories that are neither starred, owned nor saved', () => {
    const result = plan({ kind: 'save' }, [
      target(1),
      target(2, { sources: saved }),
      target(3, { sources: unsourced, status: 'gone' }),
    ]);

    expect(changedIds(result)).toEqual([3]);
    expect(result.steps[0]?.noOps).toEqual([
      { repoId: 1, reason: 'already-sourced' },
      { repoId: 2, reason: 'already-saved' },
    ]);
  });

  it('unsaves saved repositories and warns that those without a source leave the library', () => {
    const result = plan({ kind: 'unsave' }, [
      target(1),
      target(2, { sources: saved }),
      target(3, { sources: { starred: false, owned: true, saved: true } }),
    ]);

    expect(changedIds(result)).toEqual([2, 3]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 1, reason: 'not-saved' }]);
    expect(result.warnings).toEqual([{ code: 'turns-gone', count: 1 }]);
  });
});

describe('planBulk: unstar (G2, A9, D49)', () => {
  const targets = [
    target(1, { listIds: ['UL_1'] }),
    target(2, { sources: { starred: true, owned: true, saved: false } }),
    target(3, { sources: { starred: false, owned: false, saved: true } }),
    target(4),
  ];

  it('keeps the unstarred repositories as saved by default, with the warnings of G2 and A9', () => {
    const result = plan({ kind: 'unstar', keepSaved: true }, targets);

    expect(result.steps[0]?.action).toEqual({ kind: 'unstar', keepSaved: true });
    expect(changedIds(result)).toEqual([1, 2, 4]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 3, reason: 'not-starred' }]);
    expect(result.warnings).toEqual([
      { code: 'keeps-saved', count: 2 },
      { code: 'unstar-may-leave-lists', count: 1 },
      { code: 'unstar-resets-star-date', count: 3 },
    ]);
  });

  it('with remove, warns that repositories without another source leave the library', () => {
    const result = plan({ kind: 'unstar', keepSaved: false }, targets);

    expect(result.warnings).toEqual([
      { code: 'turns-gone', count: 2 },
      { code: 'unstar-may-leave-lists', count: 1 },
      { code: 'unstar-resets-star-date', count: 3 },
    ]);
  });

  it('refuses to plan an unstar without the Starring write permission', () => {
    const context = { ...CONTEXT, canWriteStars: false };

    expect(errorOf({ kind: 'unstar', keepSaved: true }, targets, context)).toBe('no-permission');
  });

  it('has no warnings when nothing is starred', () => {
    const result = plan({ kind: 'unstar', keepSaved: true }, [targets[2] ?? target(9)]);

    expect(result.changeCount).toBe(0);
    expect(result.warnings).toEqual([]);
  });
});

describe('planBulk: auto-tag assignments (T6.10)', () => {
  it('makes one step per accepted tag, with the suggested origin, on its own repositories', () => {
    const result = plan(
      {
        kind: 'autoTag',
        assignments: [
          { tag: { id: 'tag-react' }, repoIds: [1, 2, 99] },
          { tag: { name: 'cli' }, repoIds: [2, 3] },
        ],
      },
      [target(1, { tagIds: ['tag-react'] }), target(2), target(3)],
    );

    expect(result.steps.map((step) => step.action)).toEqual([
      {
        kind: 'addTag',
        tag: { kind: 'existing', id: 'tag-react', name: 'React' },
        origin: 'suggested',
      },
      { kind: 'addTag', tag: { kind: 'new', name: 'cli', normalized: 'cli' }, origin: 'suggested' },
    ]);
    expect(result.steps.map((step) => step.changes.map((change) => change.repoId))).toEqual([
      [2],
      [2, 3],
    ]);
    expect(result.changeCount).toBe(2);
    expect(result.noOpCount).toBe(1);
    expect(result.warnings).toEqual([{ code: 'creates-tag', count: 1 }]);
    expect(result.name).toBeNull();
  });

  it('merges assignments that come to one tag, so a new tag is created and counted once (L4)', () => {
    const result = plan(
      {
        kind: 'autoTag',
        assignments: [
          { tag: { name: 'vim-script' }, repoIds: [1] },
          { tag: { name: 'Vim Script' }, repoIds: [2] },
          { tag: { name: 'react_native' }, repoIds: [3] },
          { tag: { name: 'react' }, repoIds: [1] },
        ],
      },
      [target(1), target(2), target(3), target(4, { tagIds: ['tag-react'] })],
      { ...CONTEXT, tags: [...CONTEXT.tags, tag('tag-rn', 'React Native')] },
    );

    expect(result.steps.map((step) => step.action)).toEqual([
      {
        kind: 'addTag',
        tag: { kind: 'new', name: 'vim-script', normalized: 'vim-script' },
        origin: 'suggested',
      },
      {
        kind: 'addTag',
        tag: { kind: 'existing', id: 'tag-rn', name: 'React Native' },
        origin: 'suggested',
      },
      {
        kind: 'addTag',
        tag: { kind: 'existing', id: 'tag-react', name: 'React' },
        origin: 'suggested',
      },
    ]);
    expect(result.steps.map((step) => step.changes.map((change) => change.repoId))).toEqual([
      [1, 2],
      [3],
      [1],
    ]);
    expect(result.warnings).toEqual([{ code: 'creates-tag', count: 1 }]);
  });

  it('takes at most 30 tags of assignments (D20)', () => {
    const assignments = Array.from({ length: 31 }, (_, index) => ({
      tag: { name: `topic-${String(index)}` },
      repoIds: [1],
    }));

    const result = plan({ kind: 'autoTag', assignments }, [target(1)]);

    expect(result.steps).toHaveLength(30);
    expect(result.warnings).toEqual([{ code: 'creates-tag', count: 30 }]);
  });

  it('refuses no assignments, and a tag it cannot resolve', () => {
    expect(errorOf({ kind: 'autoTag', assignments: [] }, [target(1)])).toBe('empty');
    expect(
      errorOf({ kind: 'autoTag', assignments: [{ tag: { id: 'tag-old' }, repoIds: [1] }] }, [
        target(1),
      ]),
    ).toBe('tag-not-found');
  });
});

describe('planBulk: input', () => {
  it('refuses an empty selection with a message key', () => {
    const result = planBulk({ kind: 'save' }, [], CONTEXT);

    expect(result).toEqual({
      success: false,
      error: { code: 'empty', messageKey: 'errors.bulk.empty' },
    });
  });

  it('plans a repository once when it is selected twice', () => {
    expect(
      changedIds(
        plan({ kind: 'save' }, [
          target(5, { sources: { starred: false, owned: false, saved: false } }),
          target(5, { sources: { starred: false, owned: false, saved: false } }),
        ]),
      ),
    ).toEqual([5]);
  });

  it('never changes what it was given', () => {
    const frozen = Object.freeze([
      Object.freeze(target(1, { tagIds: Object.freeze(['tag-react']) })),
    ]);

    plan({ kind: 'removeTag', tagId: 'tag-react' }, frozen);

    expect(frozen[0]?.tagIds).toEqual(['tag-react']);
  });
});

describe('BULK_WARNING_KEYS', () => {
  it('names a message in both languages for every warning code', () => {
    const codes = [
      'creates-tag',
      'turns-gone',
      'keeps-saved',
      'unstar-may-leave-lists',
      'unstar-resets-star-date',
    ] as const;

    expect(Object.keys(BULK_WARNING_KEYS).toSorted()).toEqual([...codes].toSorted());
    for (const code of codes) {
      expect(en[BULK_WARNING_KEYS[code]]).toBeDefined();
      expect(he[BULK_WARNING_KEYS[code]]).toBeDefined();
    }
  });
});
