// T7.08, T7.15, FR-12 (GitHubInject #2): the badge under a card shows the tags, the note preview,
// the number of links (never which), the follow-up date and the star date, which GitHub does not
// show. T7.24: a repository only saved in the extension gets no badge on the stars tab. D53: the
// frame carries the extension's language and GitHub's color mode, nothing of the page changes.
import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { named, plain, renderInFrame, summaryOf } from '../../../tests/support/inject-ui';
import { ReposTabBadges, shownOnReposTab } from './ReposTabBadges';
import { StarsTabBadges, shownOnStarsTab } from './StarsTabBadges';

const TAGGED = summaryOf({
  tags: [
    { id: 't1', name: 'self-hosted', color: 'mint' },
    { id: 't2', name: 'to-try', color: null },
  ],
  notePreview: 'No reminders yet: issue #705 is open.',
  linkCount: 2,
  dueAt: '2026-11-03T15:00:00Z',
});

function row(): HTMLElement {
  return screen.getByRole('group', { name: named('Repo Organizer: example-org/toolkit') });
}

describe('StarsTabBadges', () => {
  it('shows the tags, the note preview, the link count, the due date and the star date', () => {
    renderInFrame(<StarsTabBadges summary={TAGGED} />);
    const text = plain(row().textContent);

    expect(text).toContain('self-hosted');
    expect(text).toContain('to-try');
    expect(text).toContain('No reminders yet: issue #705 is open.');
    expect(text).toContain('2 links');
    expect(text).toContain('Follow-up: Today, 15:00');
    expect(row().querySelector('[data-state="today"]')).not.toBeNull();
    expect(text).toContain('Starred Oct 27, 2026');
  });

  it('gives each tag its sticker tone and keeps its name in its own direction', () => {
    renderInFrame(<StarsTabBadges summary={TAGGED} />);

    const tag = screen.getByText('self-hosted').closest('.ro-tag');
    expect(tag?.getAttribute('data-tone')).toBe('mint');
    expect(screen.getByText('to-try').closest('.ro-tag')?.getAttribute('data-tone')).toMatch(/\w/u);
    expect(screen.getByText('self-hosted').tagName).toBe('BDI');
  });

  it('says a repository has no tags yet, and leaves out what it does not have', () => {
    renderInFrame(<StarsTabBadges summary={summaryOf({ starredAt: null })} />);
    const text = plain(row().textContent);

    expect(text).toContain('No tags yet');
    expect(text).not.toContain('link');
    expect(text).not.toContain('Starred');
    expect(row().querySelector('.ro-due')).toBeNull();
  });

  it('marks an overdue follow-up and a repository saved in the extension', () => {
    const summary = summaryOf({
      dueAt: '2026-11-01T09:00:00Z',
      sources: { starred: true, owned: false, saved: true },
    });
    renderInFrame(<StarsTabBadges summary={summary} />);

    expect(row().querySelector('[data-state="overdue"]')).not.toBeNull();
    expect(plain(row().textContent)).toContain('Saved in the extension');
  });

  it('shows a badge on the stars tab only for a starred repository', () => {
    expect(shownOnStarsTab(TAGGED)).toBe(true);
    expect(
      shownOnStarsTab(summaryOf({ sources: { starred: false, owned: false, saved: true } })),
    ).toBe(false);
  });

  it('writes in Hebrew from right to left when the extension is in Hebrew', () => {
    renderInFrame(<StarsTabBadges summary={summaryOf({ linkCount: 1 })} />, { locale: 'he' });
    const frame = screen.getByRole('group').closest('.ro-frame');

    expect(frame?.getAttribute('lang')).toBe('he');
    expect(frame?.getAttribute('dir')).toBe('rtl');
    expect(plain(frame?.textContent)).toContain('קישור אחד');
    expect(document.documentElement.getAttribute('dir')).toBeNull();
  });

  it('follows GitHub color mode at once', () => {
    const { services } = renderInFrame(<StarsTabBadges summary={TAGGED} />);
    const frame = row().closest('.ro-frame');

    expect(frame?.getAttribute('data-mode')).toBe('light');
    act(() => {
      services.mode.set('dark');
    });
    expect(frame?.getAttribute('data-mode')).toBe('dark');
  });
});

describe('ReposTabBadges', () => {
  it('shows the same row for a repository the viewer owns', () => {
    const owned = summaryOf({
      sources: { starred: false, owned: true, saved: false },
      linkCount: 3,
    });
    renderInFrame(<ReposTabBadges summary={owned} />);

    expect(plain(row().textContent)).toContain('3 links');
    expect(shownOnReposTab(owned)).toBe(true);
    expect(
      shownOnReposTab(summaryOf({ sources: { starred: false, owned: false, saved: true } })),
    ).toBe(false);
  });
});
