import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { tag, tagging } from '../../../../tests/support/sync-data';
import { plain, renderIn } from '../../../../tests/support/ui';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { he } from '@/shared/i18n/he';
import { NewLibraryHead } from './NewLibraryHead';

const NOW = Date.parse('2026-12-25T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

function shown() {
  const repos = [1, 2, 3, 4].map((id) =>
    sampleRepo({
      id,
      fullName: `octo/repo-${String(id)}`,
      starredAt: new Date(NOW - id * DAY).toISOString(),
    }),
  );
  const data = indexUserData({ tags: [tag('t1', 'tools')], repoTags: [tagging(1, 't1')] });
  return buildRepoViews(repos, data);
}

describe('NewLibraryHead', () => {
  it('titles the view and shows its three numbers from the records', () => {
    const onStartTriage = vi.fn();
    renderIn(
      'he',
      <NewLibraryHead
        scope="all"
        shown={shown()}
        now={NOW}
        userDataKnown
        onStartTriage={onStartTriage}
        compact={false}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(he['head.all.title']);
    expect(screen.getByRole('img', { name: he['look.head.weeks'] })).toBeTruthy();
    expect(screen.getByRole('img', { name: /25%/ })).toBeTruthy();
    const numbers = Array.from(document.querySelectorAll('.rn-kpi > b')).map((b) => b.textContent);
    expect(numbers).toEqual(['4', '1', '3']);
    expect(plain(document.querySelector('.rn-kpi-week')?.textContent)).toBe('+4 השבוע');

    fireEvent.click(screen.getByRole('button', { name: he['triage.start'] }));
    expect(onStartTriage).toHaveBeenCalledOnce();
  });

  it('leaves the unsorted number out until the user data is read', () => {
    renderIn(
      'he',
      <NewLibraryHead
        scope="starred"
        shown={shown()}
        now={NOW}
        userDataKnown={false}
        onStartTriage={vi.fn()}
        compact={false}
      />,
    );

    expect(document.querySelectorAll('.rn-kpi > b')[2]?.textContent).toBe('');
  });

  it('keeps only the title beside the open details', () => {
    renderIn(
      'he',
      <NewLibraryHead
        scope={null}
        shown={shown()}
        now={NOW}
        userDataKnown
        onStartTriage={vi.fn()}
        compact
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(he['head.custom.title']);
    expect(document.querySelector('.rn-kpis')).toBeNull();
    expect(document.querySelector('.rn-head-compact')).not.toBeNull();
  });
});
