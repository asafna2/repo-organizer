// D63: removing a tag from a selection that holds an own fork. A fork that only shows the tag from
// its original keeps showing it, so the preview says so apart; with its original in the selection,
// the original loses the tag and the fork loses it with it (final code audit LOW-2).
import { describe, expect, it } from 'vitest';
import type { Tag } from '@/shared/db/types';
import { planBulk } from './bulk-plan';
import type { BulkPlan, PlanContext, PlanTarget } from './bulk-types';

const META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };
const REACT: Tag = { id: 'tag-react', name: 'React', normalized: 'react', color: null, ...META };
const CONTEXT: PlanContext = { tags: [REACT], folders: [], canWriteStars: true };

function target(id: number, overrides: Partial<PlanTarget> = {}): PlanTarget {
  return {
    id,
    fullName: `example-org/repo-${String(id)}`,
    nodeId: `R_${String(id)}`,
    status: 'active',
    sources: { starred: true, owned: false, saved: false },
    tagIds: [],
    folderIds: [],
    followUp: null,
    ...overrides,
  };
}

function removeReact(targets: readonly PlanTarget[]): BulkPlan {
  const result = planBulk({ kind: 'removeTag', tagId: REACT.id }, targets, CONTEXT);
  if (!result.success) {
    throw new Error(`Expected a plan, got ${result.error.code}.`);
  }
  return result.data;
}

const ORIGINAL = target(9, { tagIds: [REACT.id], shownTagIds: [REACT.id], originalId: null });
const FORK = target(10, { shownTagIds: [REACT.id], originalId: 9 });

describe('planBulk: removing a tag an own fork shows from its original', () => {
  it('says the fork gets the tag from its original when the original keeps it', () => {
    const result = removeReact([FORK]);

    expect(result.steps[0]?.changes).toEqual([]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 10, reason: 'inherited-tag' }]);
  });

  it('counts the fork as lacking the tag when its original in the selection loses it', () => {
    const result = removeReact([ORIGINAL, FORK]);

    expect(result.steps[0]?.changes.map(({ repoId }) => repoId)).toEqual([9]);
    expect(result.steps[0]?.noOps).toEqual([{ repoId: 10, reason: 'lacks-tag' }]);
  });

  it('judges the fork the same with the original listed after it', () => {
    const result = removeReact([FORK, ORIGINAL]);

    expect(result.steps[0]?.noOps).toEqual([{ repoId: 10, reason: 'lacks-tag' }]);
  });
});
