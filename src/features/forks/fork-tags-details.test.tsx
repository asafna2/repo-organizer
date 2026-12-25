// D63 (Details.dc.html): the details of an own fork show its own tags in the picker and, under
// them, the original's in a dashed box that cannot remove them, with where they come from and
// "Edit in the original". The details of an original list the user's own forks of it, in the
// place a fork's section takes, with how each stands and "Open the fork"; with the setting on,
// its tags section says that its tags show on the fork too.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { playBackground } from '../../../tests/support/background';
import { statusOf } from '../../../tests/support/forks';
import { tag, tagging } from '../../../tests/support/sync-data';
import { plain, renderIn } from '../../../tests/support/ui';
import { RepoDetails } from '@/features/dashboard-ui/RepoDetails';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { Locale } from '@/shared/i18n/locale';
import type { Repo } from '@/shared/db/types';
import { WHOLE_NAME } from '@/shared/ui/WholeName';

const NOW = Date.parse('2026-11-08T12:00:00.000Z');
const PARENT = 'example-org/tool';

const TRIALS = tag('tag-trials', 'Trials');
const DRAWING = tag('tag-drawing', 'Drawing');
const REACT = tag('tag-react', 'React');

function views(
  forkTags: boolean,
  upstreamFields: Partial<Repo> = {},
  forkOwnTags = true,
  upstreamOwnTags = true,
) {
  const upstream = sampleRepo({ id: 9, nodeId: 'R_9', fullName: PARENT, ...upstreamFields });
  const fork = sampleRepo({
    id: 10,
    nodeId: 'R_10',
    fullName: 'example-user/tool',
    ownerLogin: 'example-user',
    isFork: true,
    starredAt: null,
    sources: { starred: false, owned: true },
  });
  const data = indexUserData({
    tags: [TRIALS, DRAWING, REACT],
    repoTags: [
      ...(forkOwnTags ? [tagging(10, TRIALS.id)] : []),
      ...(upstreamOwnTags ? [tagging(9, DRAWING.id), tagging(9, REACT.id)] : []),
    ],
    forkStatus: [
      statusOf(10, {
        fullName: 'example-user/tool',
        parentFullName: PARENT,
        parentKey: PARENT,
        state: 'behind',
        behindBy: 12,
      }),
    ],
  });
  const [original, own] = buildRepoViews([upstream, fork], data, { forkTags });
  if (original === undefined || own === undefined) {
    throw new Error('No views.');
  }
  return { original, own };
}

/** Whether `element` is the box that keeps a repository name whole inside a sentence. */
function isWholeName(element: HTMLElement): boolean {
  return (
    element.dir === 'ltr' && WHOLE_NAME.split(' ').every((name) => element.classList.contains(name))
  );
}

function details(
  locale: Locale,
  which: 'original' | 'own',
  forkTags = true,
  upstreamFields: Partial<Repo> = {},
  forkOwnTags = true,
  upstreamOwnTags = true,
) {
  const onOpenRepo = vi.fn();
  const repo = views(forkTags, upstreamFields, forkOwnTags, upstreamOwnTags)[which];
  renderIn(
    locale,
    <RepoDetails
      repo={repo}
      now={NOW}
      onClose={vi.fn()}
      onOpenRepo={onOpenRepo}
      forkTags={forkTags}
    />,
  );
  return onOpenRepo;
}

beforeEach(() => {
  fakeBrowser.reset();
  playBackground(() => 'errors.messaging.unsupported');
});

describe('the original tags in the details of an own fork (D63)', () => {
  it.each([
    ['en', en],
    ['he', he],
  ] as const)('shows them in a dashed box under the own tags (%s)', (locale, catalog) => {
    const onOpenRepo = details(locale, 'own');

    const tags = screen.getByRole('region', { name: catalog['details.tags'] });
    const box = within(tags).getByRole('list', { name: catalog['tags.fromOriginal.list'] });
    expect(
      within(box)
        .getAllByRole('listitem')
        .map((item) => plain(item.textContent)),
    ).toEqual(['Drawing', 'React']);
    const stickers = [...box.querySelectorAll('[data-tone]')];
    expect(stickers.every((sticker) => sticker.className.includes('border-dashed'))).toBe(true);
    expect(within(box).queryByRole('button')).toBeNull();
    const frame = box.parentElement;
    expect(frame?.className).toContain('border-dashed');
    expect(within(frame ?? box).getByText(catalog['tags.fromOriginal'])).toBeDefined();
    expect(plain(frame?.textContent)).toContain(
      catalog['tags.fromOriginal.body'].replace('{parent}', PARENT),
    );
    expect(within(tags).getByText(PARENT).tagName).toBe('BDI');

    fireEvent.click(screen.getByRole('button', { name: catalog['tags.fromOriginal.edit'] }));
    expect(onOpenRepo).toHaveBeenCalledWith(9);
  });

  it('keeps the own tags in the picker, removable, and none of the original', () => {
    details('en', 'own');

    const tags = screen.getByRole('region', { name: en['details.tags'] });
    const removable = within(tags)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? '')
      .filter((label) => label !== '');
    expect(removable.some((label) => label.includes('Trials'))).toBe(true);
    expect(removable.some((label) => label.includes('Drawing'))).toBe(false);
  });

  it('shows no box and no "Open the original" once the original left the library', () => {
    details('en', 'own', true, { sources: { starred: false, owned: false }, starredAt: null });

    const section = screen.getByRole('region', { name: en['fork.title'] });
    expect(plain(section.textContent)).toContain(PARENT);
    expect(screen.queryByText(en['tags.fromOriginal'])).toBeNull();
    expect(screen.queryByRole('button', { name: en['fork.openOriginal'] })).toBeNull();
  });

  // The user's look at the screenshots (2026-12-25): "No tags yet" stood right above the box.
  it('says no "No tags yet" above the box of a fork with only the original tags', () => {
    details('en', 'own', true, {}, false);

    expect(screen.getByText(en['tags.fromOriginal'])).toBeDefined();
    expect(screen.queryByText(en['tags.none'])).toBeNull();
  });

  it('says "No tags yet" for that fork with the setting off, with no box', () => {
    details('en', 'own', false, {}, false);

    expect(screen.getByText(en['tags.none'])).toBeDefined();
    expect(screen.queryByText(en['tags.fromOriginal'])).toBeNull();
  });

  // Code review LOW-6 (Details.dc.html): the picker of an own fork adds to the fork.
  it.each([
    ['en', en],
    ['he', he],
  ] as const)(
    'labels the picker of an own fork and of the original apart (%s)',
    (locale, catalog) => {
      details(locale, 'own');
      expect(screen.getByLabelText(catalog['tags.picker.labelFork'])).toBeDefined();
    },
  );

  it('keeps "Add a tag" on the picker of the original', () => {
    details('he', 'original');

    expect(screen.getByLabelText(he['tags.picker.label'])).toBeDefined();
    expect(screen.queryByLabelText(he['tags.picker.labelFork'])).toBeNull();
  });

  it('shows no box with the setting off', () => {
    details('en', 'own', false);

    expect(screen.queryByRole('list', { name: en['tags.fromOriginal.list'] })).toBeNull();
    expect(screen.queryByText(en['tags.fromOriginal'])).toBeNull();
  });
});

describe('the own forks in the details of an original (D63)', () => {
  it.each([
    ['en', en],
    ['he', he],
  ] as const)('lists the fork, how it stands, and opens it (%s)', (locale, catalog) => {
    const onOpenRepo = details(locale, 'original');

    const section = screen.getByRole('region', { name: catalog['fork.yourFork'] });
    const name = within(section).getByText('example-user/tool');
    expect(name.tagName).toBe('BDI');
    expect(name.className).toContain('font-mono');
    expect(plain(section.textContent)).toContain(
      locale === 'en' ? 'Behind by 12 commits' : 'מאחור ב-12 קומיטים',
    );
    fireEvent.click(within(section).getByRole('button', { name: catalog['fork.openFork'] }));
    expect(onOpenRepo).toHaveBeenCalledWith(10);
    expect(screen.queryByRole('region', { name: catalog['fork.title'] })).toBeNull();
  });

  it('says in the tags section that its tags show on the fork, with the setting on only', () => {
    details('he', 'original');
    const tags = screen.getByRole('region', { name: he['details.tags'] });
    expect(within(tags).getByText(he['tags.onForks'])).toBeDefined();
  });

  // Final code audit LOW-1: an untagged original said "No tags yet" and then that its tags show on
  // the fork.
  it('says nothing of the fork under "No tags yet" on an original with no tags', () => {
    details('en', 'original', true, {}, true, false);

    const tags = screen.getByRole('region', { name: en['details.tags'] });
    expect(within(tags).getByText(en['tags.none'])).toBeDefined();
    expect(screen.queryByText(en['tags.onForks'])).toBeNull();
    expect(screen.getByRole('region', { name: en['fork.yourFork'] })).toBeDefined();
  });

  it('says nothing of the fork in the tags section with the setting off', () => {
    details('en', 'original', false);

    expect(screen.getByRole('region', { name: en['fork.yourFork'] })).toBeDefined();
    expect(screen.queryByText(en['tags.onForks'])).toBeNull();
  });

  // The coordinator's look at the Hebrew shot (2026-12-25): the box read "מ-example-" on one line
  // and "org/tool" on the next. A name inside a sentence is one box that never splits.
  it.each(['en', 'he'] as const)(
    'keeps the original name whole in its sentences (%s)',
    (locale) => {
      details(locale, 'own');

      const names = screen.getAllByText(PARENT, { selector: 'bdi' });
      expect(names).toHaveLength(2);
      expect(names.every(isWholeName)).toBe(true);
    },
  );

  it('keeps the fork name whole in "Your fork"', () => {
    details('he', 'original');

    const names = screen.getAllByText('example-user/tool', { selector: 'bdi' });
    expect(names).toHaveLength(1);
    expect(names.every(isWholeName)).toBe(true);
  });

  it('words the details as the design canvas does', () => {
    expect(he['tags.fromOriginal']).toBe('מהמקור');
    expect(he['tags.fromOriginal.body']).toBe('התגים האלה מגיעים מ-{parent}, ומשתנים יחד איתו.');
    expect(he['tags.fromOriginal.edit']).toBe('עריכה במקור');
    expect(he['tags.onForks']).toBe('התגים האלה מופיעים גם על ה-fork שלך.');
    expect(he['fork.yourFork']).toBe('ה-fork שלך');
    expect(he['fork.openFork']).toBe('פתיחת ה-fork');
    expect(en['tags.fromOriginal']).toBe('From the original');
    expect(en['tags.fromOriginal.title']).toBe('From the original: {parent}');
    expect(en['tags.fromOriginal.body']).toBe('These tags come from {parent} and change with it.');
    expect(en['tags.fromOriginal.edit']).toBe('Edit in the original');
    expect(en['tags.onForks']).toBe('These tags also show on your fork.');
    expect(en['fork.yourFork']).toBe('Your fork');
    expect(en['fork.openFork']).toBe('Open the fork');
    expect(en['card.ownFork']).toBe('Your fork');
    expect(en['card.hasFork']).toBe('You have a fork');
    expect(he['card.ownFork']).toBe('ה-fork שלך');
    expect(he['card.hasFork']).toBe('יש לך fork');
  });
});
