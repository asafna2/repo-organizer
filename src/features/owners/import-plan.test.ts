// T7.23 (FR-19, D45-D47): the plan of an owner-page import says, before anything is written, what
// happens to each chosen repository: star it on GitHub or save it in the extension, and into
// which folder; a repository already in the library is skipped; without Starring write a star
// becomes a save; the default folder is a new one named after the owner, or the top-level folder
// of that name when it exists. Nothing is filed by topics or language.
import { describe, expect, it } from 'vitest';
import type { GitHubRepoFields } from '@/shared/db/types';
import { repoFields } from '../../../tests/fixtures/corpus';
import { folderFixture } from '../../../tests/fixtures/folders';
import { planImport, previewOf, type ImportChoice, type PlanInput } from './import-plan';

function listed(...ids: readonly number[]): ReadonlyMap<number, GitHubRepoFields> {
  return new Map(
    ids.map((id) => [
      id,
      repoFields({
        id,
        nodeId: `R_${String(id)}`,
        fullName: `example-org/repo-${String(id)}`,
        ownerLogin: 'example-org',
        topics: ['kicad', 'hardware'],
        language: 'HTML',
      }),
    ]),
  );
}

const OWNER = { kind: 'owner-folder' } as const;
const NONE = { kind: 'none' } as const;

function input(choices: readonly ImportChoice[], extra: Partial<PlanInput> = {}): PlanInput {
  return {
    ownerLogin: 'example-org',
    choices,
    listed: listed(1, 2, 3, 4),
    inLibrary: new Set(),
    folders: [folderFixture('work')],
    canWriteStars: true,
    ...extra,
  };
}

function planOf(choices: readonly ImportChoice[], extra: Partial<PlanInput> = {}) {
  const plan = planImport(input(choices, extra));
  if (!plan.success) {
    throw new Error(`Expected a plan, got ${plan.error.code}.`);
  }
  return plan.data;
}

describe('planImport', () => {
  it('plans a star or a save per chosen repository, in the order chosen', () => {
    const plan = planOf([
      { id: 3, action: 'star', target: OWNER },
      { id: 1, action: 'save', target: OWNER },
      { id: 2, action: 'save', target: { kind: 'folder', folderId: 'work' } },
      { id: 4, action: 'save', target: NONE },
    ]);

    expect(plan.items.map((item) => [item.repo.id, item.action, item.folder, item.status])).toEqual(
      [
        [3, 'star', { kind: 'owner' }, 'pending'],
        [1, 'save', { kind: 'owner' }, 'pending'],
        [2, 'save', { kind: 'folder', id: 'work' }, 'pending'],
        [4, 'save', null, 'pending'],
      ],
    );
    expect(plan.ownerFolder).toEqual({ name: 'example-org', existingId: null });
    expect(previewOf(plan)).toEqual({
      counts: { star: 1, save: 3, skipped: 0, downgraded: 0 },
      createFolders: ['example-org'],
      reuseFolder: null,
    });
  });

  it('skips a repository already in the library, and creates no folder only it would fill', () => {
    const plan = planOf(
      [
        { id: 1, action: 'star', target: OWNER },
        { id: 2, action: 'save', target: NONE },
      ],
      { inLibrary: new Set([1]) },
    );

    expect(plan.items.map((item) => [item.repo.id, item.status, item.folder])).toEqual([
      [1, 'skipped', null],
      [2, 'pending', null],
    ]);
    expect(plan.ownerFolder).toBeNull();
    expect(previewOf(plan)).toEqual({
      counts: { star: 0, save: 1, skipped: 1, downgraded: 0 },
      createFolders: [],
      reuseFolder: null,
    });
  });

  it('saves instead of starring when the token cannot star (D45)', () => {
    const plan = planOf(
      [
        { id: 1, action: 'star', target: NONE },
        { id: 2, action: 'save', target: NONE },
      ],
      { canWriteStars: false },
    );

    expect(plan.items.map((item) => [item.action, item.downgraded])).toEqual([
      ['save', true],
      ['save', false],
    ]);
    expect(previewOf(plan).counts).toEqual({ star: 0, save: 2, skipped: 0, downgraded: 1 });
  });

  // The user's question (2026-11-12): the preview says the folder is the existing one, not new.
  it('reuses the top-level folder named after the owner instead of creating one (D47)', () => {
    const folders = [
      folderFixture('inner', { name: 'example-org', parentId: 'work' }),
      folderFixture('work'),
      folderFixture('mine', { name: '  Example-Org ' }),
    ];

    const plan = planOf([{ id: 1, action: 'save', target: OWNER }], { folders });

    expect(plan.ownerFolder).toEqual({ name: 'example-org', existingId: 'mine' });
    expect(previewOf(plan)).toEqual({
      counts: { star: 0, save: 1, skipped: 0, downgraded: 0 },
      createFolders: [],
      reuseFolder: 'example-org',
    });
  });

  it('names no folder to reuse when the owner folder is not chosen, though one exists', () => {
    const folders = [folderFixture('mine', { name: 'example-org' })];

    const plan = planOf([{ id: 1, action: 'save', target: NONE }], { folders });

    expect(previewOf(plan)).toMatchObject({ createFolders: [], reuseFolder: null });
  });

  it('files nothing by topics or language: a repository goes only where it was sent', () => {
    const plan = planOf(
      [
        { id: 1, action: 'save', target: NONE },
        { id: 2, action: 'star', target: NONE },
      ],
      { folders: [folderFixture('kicad'), folderFixture('html', { name: 'HTML' })] },
    );

    expect(plan.items.map((item) => item.folder)).toEqual([null, null]);
    expect(plan.ownerFolder).toBeNull();
  });

  it('refuses a repository the owner does not list, and a folder that is gone', () => {
    expect(planImport(input([{ id: 9, action: 'save', target: NONE }]))).toEqual({
      success: false,
      error: { code: 'not-listed', messageKey: 'errors.ownerImport.notListed' },
    });
    expect(
      planImport(input([{ id: 1, action: 'save', target: { kind: 'folder', folderId: 'gone' } }])),
    ).toEqual({
      success: false,
      error: { code: 'folder-not-found', messageKey: 'errors.folders.notFound' },
    });
  });
});
