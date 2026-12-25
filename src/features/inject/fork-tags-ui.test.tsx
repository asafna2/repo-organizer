// D63 (GitHub.dc.html): on github.com an own fork draws its original's tags after its own, with
// a dashed border (`data-origin`, inject-styles.ts), each with a title and a hidden prefix that
// say where it comes from: in the closed head, in the badges of the viewer's tabs and in the
// panel's details, which also say that they change with the original and offer no way to remove
// them. On the original's page, "You have a fork: ..." is a link to the fork, in the same tab,
// once the answer names it; without the name it stays text.
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  libraryStateOf,
  plain,
  renderInFrame,
  summaryOf,
  summaryStateOf,
} from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { INJECT_CSS } from './inject-styles';
import { LibraryStateLine } from './LibraryStateLine';
import { RepoHeadSummary } from './RepoHeadSummary';
import { RepoPageTags } from './RepoPageTags';
import { BadgeRow } from './StarsTabBadges';

const ORIGINAL = 'example-org/tool';
const FORK = 'example-user/tool';
const TRIALS = { id: 't-trials', name: 'Trials', color: 'mint' } as const;
const DRAWING = { id: 't-drawing', name: 'Drawing', color: 'sky' } as const;
const REACT = { id: 't-react', name: 'React', color: null } as const;
const INHERITED = { from: ORIGINAL, tags: [DRAWING, REACT] };
const BEHIND = { state: 'behind', aheadBy: 0, behindBy: 12 } as const;

/** The tag stickers under `root`, in order, with their text and whether they are dashed. */
function stickers(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('.ro-tag')].map((tag) => ({
    text: plain(tag.textContent),
    original: tag.getAttribute('data-origin') === 'original',
    title: plain(tag.getAttribute('title')),
  }));
}

const DRAWN = [
  { text: 'Trials', original: false, title: '' },
  { text: 'From the original: Drawing', original: true, title: `From the original: ${ORIGINAL}` },
  { text: 'From the original: React', original: true, title: `From the original: ${ORIGINAL}` },
];

describe('the original tags of an own fork on github.com (D63)', () => {
  it('draws them in the head after the own items, and "+N" last', () => {
    renderInFrame(
      <RepoHeadSummary
        summary={summaryStateOf({
          items: [{ kind: 'tag', ...TRIALS }],
          moreCount: 2,
          inherited: INHERITED,
        })}
      />,
    );

    const summary = screen.getByRole('group', { name: en['inject.summary.label'] });
    expect(stickers(summary)).toEqual(DRAWN);
    const items = summary.querySelector('.ro-summary-items');
    expect(items?.lastElementChild?.textContent).toContain('React');
    expect(summary.lastElementChild?.className).toContain('ro-more');
  });

  it('draws them in a badge after the own tags, and no "No tags yet" for a fork with them', () => {
    const { unmount } = renderInFrame(
      <BadgeRow summary={summaryOf({ fullName: FORK, tags: [TRIALS], inherited: INHERITED })} />,
    );
    const row = screen.getByRole('group', { name: (name) => plain(name).includes(FORK) });
    expect(stickers(row)).toEqual(DRAWN);
    unmount();

    renderInFrame(<BadgeRow summary={summaryOf({ fullName: FORK, inherited: INHERITED })} />);
    const bare = screen.getByRole('group', { name: (name) => plain(name).includes(FORK) });
    expect(plain(bare.textContent)).not.toContain(en['inject.badge.untagged']);
    expect(stickers(bare).map((tag) => tag.original)).toEqual([true, true]);
  });

  it.each([
    ['en', en],
    ['he', he],
  ] as const)(
    'draws them in the panel details, read-only, with where they come from (%s)',
    (locale, catalog) => {
      renderInFrame(
        <RepoPageTags fullName={FORK} tags={[TRIALS]} inherited={INHERITED} onDetail={vi.fn()} />,
        { locale },
      );

      const section = screen.getByRole('heading', { name: catalog['inject.tags.title'] })
        .parentElement as HTMLElement;
      expect(stickers(section).map((tag) => [tag.original, tag.title])).toEqual([
        [false, ''],
        [true, catalog['tags.fromOriginal.title'].replace('{parent}', ORIGINAL)],
        [true, catalog['tags.fromOriginal.title'].replace('{parent}', ORIGINAL)],
      ]);
      expect(plain(section.textContent)).toContain(
        catalog['tags.fromOriginal.body'].replace('{parent}', ORIGINAL),
      );
      expect(
        within(section)
          .getAllByRole('button')
          .map((b) => plain(b.textContent)),
      ).toEqual([catalog['inject.tags.add']]);
    },
  );

  it('says no "No tags yet" in the panel of a fork with only the original tags', () => {
    renderInFrame(
      <RepoPageTags fullName={FORK} tags={[]} inherited={INHERITED} onDetail={vi.fn()} />,
    );

    const section = screen.getByRole('heading', { name: en['inject.tags.title'] })
      .parentElement as HTMLElement;
    expect(plain(section.textContent)).not.toContain(en['inject.badge.untagged']);
    expect(stickers(section).map((tag) => tag.original)).toEqual([true, true]);
  });

  it('says nothing of the original in the details of a repository without its tags', () => {
    renderInFrame(<RepoPageTags fullName={FORK} tags={[TRIALS]} onDetail={vi.fn()} />);

    expect(document.querySelector('[data-origin]')).toBeNull();
    expect(plain(document.body.textContent)).not.toContain('come from');
  });

  it.each([
    ['en', 'You have a fork: Behind by 12 commits'],
    ['he', 'יש לך fork: מאחור ב-12 קומיטים'],
  ] as const)('links the original page to the named fork, in the same tab (%s)', (locale, text) => {
    renderInFrame(
      <LibraryStateLine
        state={libraryStateOf({ inLibrary: false, upstreamFork: { ...BEHIND, fullName: FORK } })}
      />,
      { locale },
    );

    const link = screen.getByRole('link', { name: (name) => plain(name) === text });
    expect(link.getAttribute('href')).toBe(`https://github.com/${FORK}`);
    expect(link.getAttribute('target')).toBeNull();
    expect(link.closest('.ro-state-part')).not.toBeNull();
  });

  it('keeps the fork text plain when the answer does not name the fork', () => {
    renderInFrame(
      <LibraryStateLine state={libraryStateOf({ inLibrary: false, upstreamFork: BEHIND })} />,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(plain(document.querySelector('.ro-state')?.textContent)).toContain(
      'You have a fork: Behind by 12 commits',
    );
  });

  it.each(['example-user/tool\uD800', 'example-user/..'])(
    'keeps the fork text plain, without throwing, for a name of another shape (%j)',
    (fullName) => {
      renderInFrame(
        <LibraryStateLine
          state={libraryStateOf({ inLibrary: false, upstreamFork: { ...BEHIND, fullName } })}
        />,
      );

      expect(screen.queryByRole('link')).toBeNull();
      expect(plain(document.querySelector('.ro-state')?.textContent)).toContain(
        'You have a fork: Behind by 12 commits',
      );
    },
  );

  // The coordinator's look at the Hebrew shot (2026-12-25): a name inside a sentence is one box
  // that never splits across the sentence's lines (.ro-name, inject-styles.ts).
  it('keeps the original name whole in the sentence of the panel', () => {
    renderInFrame(
      <RepoPageTags fullName={FORK} tags={[]} inherited={INHERITED} onDetail={vi.fn()} />,
      { locale: 'he' },
    );

    const name = screen.getByText(ORIGINAL, { selector: 'bdi' });
    expect(name.dir).toBe('ltr');
    expect(name.className).toBe('ro-name');
    expect(name.closest('.ro-from-original')).not.toBeNull();
  });

  it('dashes the original tags and draws the fork link in the stylesheet', () => {
    expect(INJECT_CSS).toContain(".ro-tag[data-origin='original'] { border-style: dashed; }");
    expect(INJECT_CSS).toMatch(/\.ro-state-link \{[^}]*text-decoration: underline/u);
    expect(he['inject.state.yourFork']).toBe('יש לך fork: {status}');
  });
});
