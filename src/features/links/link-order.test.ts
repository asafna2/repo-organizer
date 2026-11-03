import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../../tests/fixtures/corpus';
import {
  MIN_POSITION_GAP,
  POSITION_STEP,
  orderLinks,
  planMove,
  positionAtEnd,
  type LinkOrderFields,
} from './link-order';

function at(id: string, position: number, createdAt = '2026-11-03T10:00:00.000Z'): LinkOrderFields {
  return { id, position, createdAt };
}

const ids = (links: readonly LinkOrderFields[]) => links.map((link) => link.id);

describe('orderLinks', () => {
  it('orders by position, then by creation time, then by id', () => {
    const links = deepFreeze([
      at('c', 2048),
      at('b', 1024, '2026-11-03T10:00:01.000Z'),
      at('a', 1024, '2026-11-03T10:00:01.000Z'),
      at('d', 1024, '2026-11-03T09:00:00.000Z'),
    ]);

    expect(ids(orderLinks(links))).toEqual(['d', 'a', 'b', 'c']);
  });
});

describe('positionAtEnd', () => {
  it('puts a new link one step after the last one', () => {
    expect(POSITION_STEP).toBe(1024);
    expect(positionAtEnd([])).toBe(1024);
    expect(positionAtEnd([at('a', 1024), at('b', 4096)])).toBe(5120);
  });
});

describe('planMove', () => {
  const ordered = deepFreeze([at('a', 1024), at('b', 2048), at('c', 3072)]);

  it('moves a link between two neighbours by rewriting only its position', () => {
    expect(planMove(ordered, 'a', 1)).toEqual({ kind: 'one', id: 'a', position: 2560 });
    expect(planMove(ordered, 'c', 1)).toEqual({ kind: 'one', id: 'c', position: 1536 });
  });

  it('moves a link to the start or the end', () => {
    expect(planMove(ordered, 'c', 0)).toEqual({ kind: 'one', id: 'c', position: 0 });
    expect(planMove(ordered, 'a', 2)).toEqual({ kind: 'one', id: 'a', position: 4096 });
  });

  it('keeps the index in range and does nothing when the link stays where it is', () => {
    expect(planMove(ordered, 'b', 1)).toEqual({ kind: 'none' });
    expect(planMove(ordered, 'c', 99)).toEqual({ kind: 'none' });
    expect(planMove(ordered, 'a', -5)).toEqual({ kind: 'none' });
  });

  it('answers null for a link that is not in the list', () => {
    expect(planMove(ordered, 'missing', 0)).toBeNull();
  });

  it('renumbers the whole order when the gap between the neighbours is too small', () => {
    const crowded = deepFreeze([at('a', 1), at('b', 1 + MIN_POSITION_GAP / 2), at('c', 2)]);

    expect(planMove(crowded, 'c', 1)).toEqual({
      kind: 'renumber',
      positions: [
        { id: 'a', position: 1024 },
        { id: 'c', position: 2048 },
        { id: 'b', position: 3072 },
      ],
    });
  });
});
