import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { BulkPane, barButton, selectRepo } from '../../../tests/support/bulk-ui';
import { statusOf } from '../../../tests/support/forks';
import { tag, tagging } from '../../../tests/support/sync-data';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { Locale } from '@/shared/i18n/locale';

// D63 (the K item of the review of 2026-12-25): the remove part of the bulk tag dialog lists the
// selection's own tags only. When none of the selected repositories has a tag of its own but one
// of them shows its original's tags, the dialog says where those come from, not "The selected
// repositories have no tags."; with no tag from an original, or the setting off, it says that.

const db = getDb();
const DRAWING = tag('tag-drawing', 'Drawing');
const ORIGINAL = storedRepo(1, { fullName: 'example-org/repo-1', ownerLogin: 'example-org' });
const FORK = storedRepo(2, {
  isFork: true,
  sources: { starred: false, owned: true },
  starredAt: null,
});

function views(forkTags: boolean) {
  const data = indexUserData({
    tags: [DRAWING],
    repoTags: [tagging(1, DRAWING.id)],
    forkStatus: [
      statusOf(2, {
        fullName: FORK.fullName,
        parentFullName: ORIGINAL.fullName,
        parentKey: ORIGINAL.fullName,
      }),
    ],
  });
  return buildRepoViews([ORIGINAL, FORK, storedRepo(3)], data, { forkTags });
}

/** Opens the bulk tag dialog for the repositories `ids` and gives its text. */
function dialogText(locale: Locale, forkTags: boolean, ids: readonly number[]): string {
  const catalog = locale === 'en' ? en : he;
  renderIn(locale, <BulkPane db={db} views={views(forkTags)} vocabulary={[DRAWING]} />);
  for (const id of ids) {
    selectRepo(id, locale === 'en' ? 'Select' : 'בחירת');
  }
  fireEvent.click(barButton(catalog['bulk.action.tag'], catalog['bulk.bar.label']));
  return plain(within(screen.getByRole('dialog')).getByText(/./u, { selector: 'p' }).textContent);
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('the remove part of the bulk tag dialog (D63)', () => {
  it.each([
    ['en', en],
    ['he', he],
  ] as const)('says that a fork gets its only tags from its original (%s)', (locale, catalog) => {
    expect(dialogText(locale, true, [2])).toBe(catalog['bulk.tag.noneOwn']);
  });

  it('says so too with a repository without tags in the selection', () => {
    expect(dialogText('en', true, [2, 3])).toBe(en['bulk.tag.noneOwn']);
  });

  it.each([
    ['no tag from an original', true, [3]],
    ['the setting off', false, [2]],
  ] as const)('keeps "no tags" with %s', (_case, forkTags, ids) => {
    expect(dialogText('en', forkTags, ids)).toBe(en['bulk.tag.none']);
  });

  it('words the sentence as the review asks', () => {
    expect(en['bulk.tag.noneOwn']).toBe(
      'The selected repositories have no tags of their own. The tags on them come from their original.',
    );
    expect(he['bulk.tag.noneOwn']).toBe(
      'לריפוזיטוריז שבחרתם אין תגים משלהם. התגים שמופיעים עליהם מגיעים מהמקור.',
    );
  });
});
