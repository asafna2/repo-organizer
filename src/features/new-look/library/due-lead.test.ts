// D64 (S5): the repository the grid pins first at double width is the one whose follow-up fires
// soonest, when it is late or due today in the page's zone; the others keep their order.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { followUp, meta } from '../../../../tests/support/sync-data';
import { buildRepoViews, indexUserData, type RepoView } from '@/features/search/repo-view';
import { dueLead, leadFirst } from './due-lead';

const ZONE = 'Asia/Jerusalem';
// 12:00 in Jerusalem (UTC+2), on 25 December 2026.
const NOW = Date.parse('2026-12-25T10:00:00.000Z');

function views(dues: Readonly<Record<number, string>>): readonly RepoView[] {
  const ids = [1, 2, 3, 4];
  const repos = ids.map((id) => sampleRepo({ id, fullName: `octo-org/repo-${String(id)}` }));
  const followUps = Object.entries(dues).map(([id, iso]) => ({
    ...followUp(Number(id), meta(0)),
    dueAt: iso,
    nextFireAt: iso,
  }));
  return buildRepoViews(repos, indexUserData({ followUps }));
}

describe('dueLead', () => {
  it('takes the follow-up due today', () => {
    const shown = views({ 2: '2026-12-25T15:00:00.000Z', 3: '2026-12-27T07:00:00.000Z' });

    expect(dueLead(shown, NOW, ZONE)?.id).toBe(2);
  });

  it('takes a late one before one due later today', () => {
    const shown = views({ 2: '2026-12-25T15:00:00.000Z', 4: '2026-12-20T07:00:00.000Z' });

    expect(dueLead(shown, NOW, ZONE)?.id).toBe(4);
  });

  it('has none when every follow-up fires from tomorrow on, in the page zone', () => {
    // 22:00 UTC is already midnight in Jerusalem: tomorrow there.
    const shown = views({ 1: '2026-12-25T22:00:00.000Z', 3: '2027-01-02T07:00:00.000Z' });

    expect(dueLead(shown, NOW, ZONE)).toBeNull();
    expect(dueLead(views({}), NOW, ZONE)).toBeNull();
  });
});

describe('leadFirst', () => {
  it('puts the lead first and keeps the order of the others', () => {
    const shown = views({});
    const lead = shown[2] ?? null;

    expect(leadFirst(shown, lead).map((view) => view.id)).toEqual([3, 1, 2, 4]);
  });

  it('keeps the list as it is without a lead, or with the lead first already', () => {
    const shown = views({});

    expect(leadFirst(shown, null)).toBe(shown);
    expect(leadFirst(shown, shown[0] ?? null)).toBe(shown);
  });
});
