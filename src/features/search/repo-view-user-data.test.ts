import { describe, expect, it } from 'vitest';
import { deepFreeze, storedRepo } from '../../../tests/fixtures/corpus';
import type { Link, Note, RepoTag, SavedRepo, Tag } from '@/shared/db/types';
import { EMPTY_USER_DATA, buildRepoViews, indexUserData, toRepoView } from './repo-view';
import { searchRepos } from './search';

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const DELETED = { ...META, deletedAt: '2026-11-03T11:00:00.000Z' };

function tag(id: string, name: string, deleted = false): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...(deleted ? DELETED : META) };
}

function tagging(repoId: number, tagId: string, deleted = false): RepoTag {
  return { repoId, tagId, origin: 'manual', ...(deleted ? DELETED : META) };
}

function link(
  id: string,
  repoId: number | null,
  url: string,
  title: string,
  deleted = false,
): Link {
  const owner =
    repoId === null ? { repoId: null, folderId: 'folder-1' } : { repoId, folderId: null };
  return {
    id,
    ...owner,
    url,
    title,
    position: 1024,
    createdAt: META.updatedAt,
    ...(deleted ? DELETED : META),
  };
}

function note(repoId: number, body: string, deleted = false): Note {
  return { repoId, body, ...(deleted ? DELETED : META) };
}

function saved(repoId: number, savedAt: string, deleted = false): SavedRepo {
  const fullName = `example-user/repo-${String(repoId)}`;
  return {
    repoId,
    nodeId: null,
    fullName,
    savedAt,
    importBatchId: null,
    ...(deleted ? DELETED : META),
  };
}

const records = deepFreeze({
  tags: [tag('t-ui', 'UI Kits'), tag('t-cli', 'cli'), tag('t-old', 'old', true)],
  repoTags: [
    tagging(1, 't-ui'),
    tagging(1, 't-cli'),
    tagging(1, 't-old'),
    tagging(2, 't-cli', true),
  ],
  notes: [note(1, 'כדאי לנסות את הספרייה הזאת'), note(2, 'removed text', true)],
  links: [
    link('l-1', 1, 'https://drive.google.com/file/d/secret-id/view?usp=sharing', 'מחקר מתחרים'),
    link('l-2', 1, 'https://example.com/', 'Docs'),
    link('l-3', 1, 'https://example.org/gone', 'Removed', true),
    link('l-4', null, 'https://example.net/folder', 'Folder link'),
  ],
  savedRepos: [saved(3, '2026-11-02T08:00:00.000Z'), saved(4, '2026-11-01T08:00:00.000Z', true)],
});

const data = indexUserData(records);
const views = buildRepoViews(
  [1, 2, 3, 4].map((id) => storedRepo(id, { description: null, topics: [] })),
  data,
);

function viewOf(id: number) {
  const found = views.find((view) => view.id === id);
  if (found === undefined) {
    throw new Error(`no view ${String(id)}`);
  }
  return found;
}

describe('toRepoView without user data (Phase 2 callers)', () => {
  it('has no tags, note, links or saved state, and the Phase 2 search text', () => {
    const view = toRepoView(storedRepo(5, { description: 'A tool', topics: ['cli'] }));

    expect(view).toMatchObject({
      tags: [],
      tagIds: [],
      note: null,
      linkCount: 0,
      savedAt: null,
      sources: { starred: true, owned: false, saved: false },
    });
    expect(view.searchText).toBe('example-user/repo-5\na tool\ncli');
    expect(toRepoView(storedRepo(5), EMPTY_USER_DATA)).toEqual(toRepoView(storedRepo(5)));
  });
});

describe('toRepoView with user data', () => {
  it('joins the live tags by normalized name, and leaves deleted tags and taggings out', () => {
    expect(viewOf(1).tags.map((item) => item.name)).toEqual(['cli', 'UI Kits']);
    expect(viewOf(1).tagIds).toEqual(['t-cli', 't-ui']);
    expect(viewOf(2).tags).toEqual([]);
  });

  it('joins the live note only', () => {
    expect(viewOf(1).note).toBe('כדאי לנסות את הספרייה הזאת');
    expect(viewOf(2).note).toBeNull();
  });

  it('counts the live links of the repository; folder links are not its links (T3.19)', () => {
    expect(viewOf(1).linkCount).toBe(2);
    expect(viewOf(2).linkCount).toBe(0);
  });

  it('shows the saved state as a third source with its date (FR-19)', () => {
    expect(viewOf(3).sources).toEqual({ starred: true, owned: false, saved: true });
    expect(viewOf(3).savedAt).toBe('2026-11-02T08:00:00.000Z');
    expect(viewOf(4).sources.saved).toBe(false);
    expect(viewOf(4).savedAt).toBeNull();
  });
});

describe('search over user data', () => {
  const found = (text: string) => searchRepos(views, text).map((view) => view.id);

  it('finds a word of a Hebrew note (T3.08)', () => {
    expect(found('הספרייה')).toEqual([1]);
    expect(found('ספרייה לנסות')).toEqual([1]);
  });

  it('finds tag names in any case', () => {
    expect(found('ui kits')).toEqual([1]);
    expect(found('CLI')).toEqual([1]);
  });

  it('finds the host of a link: drive finds the repository linked to drive.google.com (T3.20)', () => {
    expect(found('drive')).toEqual([1]);
    expect(found('google.com')).toEqual([1]);
  });

  it('finds link titles, Hebrew ones too', () => {
    expect(found('מתחרים')).toEqual([1]);
    expect(found('docs')).toEqual([1]);
  });

  it('never searches the path or the query of a link URL', () => {
    expect(found('secret-id')).toEqual([]);
    expect(found('usp=sharing')).toEqual([]);
    expect(found('view')).toEqual([]);
  });

  it('ignores deleted notes, tags and links, and folder links', () => {
    expect(found('removed')).toEqual([]);
    expect(found('old')).toEqual([]);
    expect(found('folder')).toEqual([]);
    expect(found('example.net')).toEqual([]);
  });
});
