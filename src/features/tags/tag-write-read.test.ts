import { describe, expect, it } from 'vitest';
import type { Tag } from '@/shared/db/types';
import { hasWrite } from './tag-write-read';

// Round 29: whether the library's read of the live tags has a write made on a tag's view.

function tag(id: string, name: string, updatedAt: string): Tag {
  return {
    id,
    name,
    normalized: name.toLowerCase(),
    color: null,
    updatedAt,
    deletedAt: null,
    deviceId: 'device-a',
  };
}

const BEFORE = '2026-12-27T10:00:00.000Z';
const WRITE = '2026-12-27T10:00:01.000Z';
const LATER = '2026-12-27T10:00:02.000Z';

describe('hasWrite', () => {
  it('waits for a rename that kept the id, until the read has its stamp or a later one', () => {
    const write = { from: 't1', to: tag('t1', 'automation', WRITE) };

    expect(hasWrite([tag('t1', 'autmation', BEFORE)], write)).toBe(false);
    expect(hasWrite([tag('t1', 'automation', WRITE)], write)).toBe(true);
    expect(hasWrite([tag('t1', 'automatic', LATER)], write)).toBe(true);
  });

  it('takes a read without the tag as one after the write', () => {
    expect(hasWrite([], { from: 't1', to: tag('t1', 'automation', WRITE) })).toBe(true);
  });

  it('waits for a merge, or a revived record, until the tag the view was on is gone', () => {
    const merged = { from: 't1', to: tag('t2', 'automation', BEFORE) };
    const revived = { from: 't1', to: tag('t3', 'automation', WRITE) };
    const before = [tag('t1', 'autmation', BEFORE), tag('t2', 'automation', BEFORE)];

    expect(hasWrite(before, merged)).toBe(false);
    expect(hasWrite(before, revived)).toBe(false);
    expect(hasWrite([tag('t2', 'automation', BEFORE)], merged)).toBe(true);
    expect(hasWrite([tag('t3', 'automation', WRITE)], revived)).toBe(true);
  });
});
