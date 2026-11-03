import { describe, expect, it } from 'vitest';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { plain, renderIn } from '../../../tests/support/ui';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import { DueChip } from './DueChip';

// T5.07, D50 (Main.dc.html): the follow-up date on a card and a row. Due today is the only
// highlighted state: the chip carries data-due="today" with its data-hl="due-today" part, so the
// highlight comes from states.css alone. Overdue takes the danger fill, later dates a plain frame.
// The eye reads the date next to a clock icon; assistive technology hears "Follow-up: <date>".
const ZONE = 'Asia/Jerusalem';
const NOW = Date.parse('2026-11-03T10:00:00Z');

function viewDueAt(iso: string | null): RepoView {
  const repo = sampleRepo({ id: 7, fullName: 'example-org/catalog-tool' });
  const followUps = iso === null ? [] : [followUpFixture(7, { dueAt: iso, nextFireAt: iso })];
  return toRepoView(repo, indexUserData({ followUps }));
}

function chip(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-follow-up]');
  if (element === null) {
    throw new Error('no follow-up chip');
  }
  return element;
}

function shown(element: HTMLElement): string {
  return plain(element.querySelector('[aria-hidden="true"]:not(svg)')?.textContent);
}

function spoken(element: HTMLElement): string {
  return plain(element.querySelector('.sr-only')?.textContent);
}

describe('DueChip', () => {
  it('highlights a date later today through the due-today state, and names it', () => {
    renderIn('en', <DueChip repo={viewDueAt('2026-11-03T15:30:00Z')} now={NOW} timeZone={ZONE} />);

    const element = chip();
    expect(element.getAttribute('data-due')).toBe('today');
    expect(element.getAttribute('data-hl')).toBe('due-today');
    expect(shown(element)).toBe('Today, 17:30');
    expect(spoken(element)).toBe('Follow-up: Today, 17:30');
    expect(element.className).not.toMatch(/bg-danger/u);
  });

  it('shows an overdue date with the danger fill and no highlight', () => {
    renderIn('en', <DueChip repo={viewDueAt('2026-11-01T07:00:00Z')} now={NOW} timeZone={ZONE} />);

    const element = chip();
    expect(element.hasAttribute('data-due')).toBe(false);
    expect(element.hasAttribute('data-hl')).toBe(false);
    expect(element.className).toMatch(/bg-danger/u);
    expect(element.className).toMatch(/text-on-danger/u);
    expect(shown(element)).toBe('2 days overdue');
  });

  it('frames a later date plainly', () => {
    renderIn('en', <DueChip repo={viewDueAt('2026-11-06T07:00:00Z')} now={NOW} timeZone={ZONE} />);

    const element = chip();
    expect(element.hasAttribute('data-due')).toBe(false);
    expect(element.className).toMatch(/border-frame/u);
    expect(shown(element)).toBe('In 3 days, 09:00');
  });

  it('shows nothing without an open follow-up', () => {
    const { container } = renderIn(
      'en',
      <DueChip repo={viewDueAt(null)} now={NOW} timeZone={ZONE} />,
    );

    expect(container.textContent).toBe('');
  });

  it('reads in Hebrew', () => {
    renderIn('he', <DueChip repo={viewDueAt('2026-11-04T07:00:00Z')} now={NOW} timeZone={ZONE} />);

    expect(spoken(chip())).toBe('מעקב: מחר, 09:00');
    expect(shown(chip())).toBe('מחר, 09:00');
  });
});
