import { describe, expect, it } from 'vitest';
import { buildMembershipIndex, listIdsOf } from './membership-index';

const lists = [
  { listId: 'UL_2', items: [{ nodeId: 'R_1' }, { nodeId: 'R_2' }] },
  { listId: 'UL_1', items: [{ nodeId: 'R_1' }, { nodeId: 'R_1' }] },
  { listId: 'UL_3', items: [] },
];

describe('membership-index (PRD 3.8, GNF Q2)', () => {
  it('maps each node id to the set of lists that hold it', () => {
    const index = buildMembershipIndex(lists);

    expect(index).toEqual(
      new Map([
        ['R_1', new Set(['UL_2', 'UL_1'])],
        ['R_2', new Set(['UL_2'])],
      ]),
    );
  });

  it('gives the lists of a node by id, none for a node in no list or without an id', () => {
    const index = buildMembershipIndex(lists);

    expect(listIdsOf(index, 'R_1')).toEqual(['UL_1', 'UL_2']);
    expect(listIdsOf(index, 'R_9')).toEqual([]);
    expect(listIdsOf(index, null)).toEqual([]);
    expect(buildMembershipIndex([]).size).toBe(0);
  });
});
