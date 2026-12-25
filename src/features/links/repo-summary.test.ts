import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { buildFolderTree } from '@/features/folders/folder-tree';
import { indexUserData, toRepoView, type UserDataRecords } from '@/features/search/repo-view';
import type { RepoTag, Tag } from '@/shared/db/types';
import type { Locale } from '@/shared/i18n/locale';
import { createTranslator } from '@/shared/i18n/translate';
import { repoSummaryOf, summaryTitle } from './repo-summary';

// The user's feedback (2026-11-12): under "This repo is already in your library" the popup says
// where the repository is, on one quiet line: its folders by name, then its tags, from the index
// the popup already reads (RepoView and the folder tree), so nothing more is read for it.

const META = { updatedAt: '2026-11-12T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const DELETED = { deletedAt: '2026-11-12T11:00:00.000Z', updatedAt: '2026-11-12T11:00:00.000Z' };
const isolated = (text: string) => `⁨${text}⁩`;

function tagOf(id: string, name: string): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...META };
}

function taggingOf(tagId: string): RepoTag {
  return { repoId: 1, tagId, origin: 'manual', ...META };
}

const FOLDERS: Pick<UserDataRecords, 'folders' | 'folderItems'> = {
  folders: [
    folderFixture('f-tools', { name: 'Tools' }),
    folderFixture('f-research', { name: 'Research', position: 2048 }),
    folderFixture('f-hebrew', { name: 'מחקר', position: 3072 }),
    folderFixture('f-other', { name: 'Elsewhere' }),
    folderFixture('f-old', { name: 'Old', ...DELETED }),
  ],
  folderItems: [
    folderItemFixture('f-tools', 1),
    folderItemFixture('f-research', 1),
    folderItemFixture('f-hebrew', 1),
    folderItemFixture('f-other', 2),
    folderItemFixture('f-old', 1),
  ],
};

const ORGANIZED: UserDataRecords = {
  ...FOLDERS,
  tags: [tagOf('t-1', 'self-hosted'), tagOf('t-2', 'Agents'), tagOf('t-3', 'unused')],
  repoTags: [taggingOf('t-1'), taggingOf('t-2')],
};

function summaryFor(records: UserDataRecords, locale: Locale = 'en') {
  const data = indexUserData(records);
  return repoSummaryOf(toRepoView(storedRepo(1), data), data.folderTree, locale);
}

describe('repoSummaryOf', () => {
  it('gives its live folders by name in the language of the page, then its tags', () => {
    expect(summaryFor(ORGANIZED)).toEqual({
      folders: ['Research', 'Tools', 'מחקר'],
      tags: ['Agents', 'self-hosted'],
    });
    expect(summaryFor(ORGANIZED, 'he')?.folders).toEqual(['מחקר', 'Research', 'Tools']);
  });

  it('lists the original tags of an own fork after its own (D63)', () => {
    const data = indexUserData({
      tags: [tagOf('t-react', 'React')],
      repoTags: [taggingOf('t-react')],
    });
    const view = {
      ...toRepoView(storedRepo(1, { fullName: 'example-user/tool' }), data),
      inheritedTags: [tagOf('t-ui', 'UI')],
    };

    expect(repoSummaryOf(view, buildFolderTree([]), 'en')).toEqual({
      folders: [],
      tags: ['React', 'UI'],
    });
  });

  it('leaves out a folder the tree does not have', () => {
    const data = indexUserData(ORGANIZED);
    const view = toRepoView(storedRepo(1), data);

    expect(repoSummaryOf(view, buildFolderTree([]), 'en')).toEqual({
      folders: [],
      tags: ['Agents', 'self-hosted'],
    });
  });

  it('gives the folders alone when it has no tag', () => {
    expect(summaryFor(FOLDERS)).toEqual({ folders: ['Research', 'Tools', 'מחקר'], tags: [] });
  });

  it('is null without a folder and a tag, whatever else it has', () => {
    expect(summaryFor({})).toBeNull();
    expect(
      summaryFor({ notes: [{ repoId: 1, body: 'A note.', ...META }], tags: [tagOf('t-9', 'x')] }),
    ).toBeNull();
  });
});

describe('summaryTitle', () => {
  it('says it all on two lines, each name isolated from the text around it', () => {
    const summary = { folders: ['Research', 'Tools'], tags: ['agents'] };

    expect(summaryTitle(summary, createTranslator('en'), 'en')).toBe(
      `Folders: ${isolated('Research')}, ${isolated('Tools')}\nTag: ${isolated('agents')}`,
    );
  });

  it('counts in Hebrew, and leaves out a part that is empty', () => {
    const t = createTranslator('he');

    expect(summaryTitle({ folders: ['מחקר'], tags: [] }, t, 'he')).toBe(
      `תיקייה: ${isolated('מחקר')}`,
    );
    expect(summaryTitle({ folders: [], tags: ['agents', 'self-hosted'] }, t, 'he')).toBe(
      `תגים: ${isolated('agents')}, ${isolated('self-hosted')}`,
    );
  });
});
