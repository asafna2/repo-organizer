import { describe, expect, it } from 'vitest';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { STAMP_STEP_MS, createStamper, nextStamp } from './stamp';

const NOW = Date.parse('2026-11-03T10:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('nextStamp (PRD 3.7: max(now, last known + 1 ms))', () => {
  it('is the current time when nothing later is known', () => {
    expect(nextStamp(NOW)).toBe('2026-11-03T10:00:00.000Z');
    expect(nextStamp(NOW, [iso(NOW - 5000), null, undefined])).toBe(iso(NOW));
  });

  it('is one step after the latest known stamp when that is not in the past', () => {
    expect(STAMP_STEP_MS).toBe(1);
    expect(nextStamp(NOW, [iso(NOW)])).toBe(iso(NOW + 1));
    expect(nextStamp(NOW, [iso(NOW + 60_000), iso(NOW - 1)])).toBe(iso(NOW + 60_001));
  });

  it('ignores a known value that is not a date', () => {
    expect(nextStamp(NOW, ['not a date', ''])).toBe(iso(NOW));
  });
});

describe('createStamper', () => {
  it('keeps increasing when the clock goes backwards', () => {
    const clock = manualClock(NOW);
    const stamper = createStamper(clock);

    const first = stamper.next();
    clock.set(NOW - 3_600_000);
    const second = stamper.next();
    const third = stamper.next();

    expect(first).toBe(iso(NOW));
    expect(second).toBe(iso(NOW + 1));
    expect(third).toBe(iso(NOW + 2));
  });

  it('gives a new stamp within the same millisecond', () => {
    const stamper = createStamper(manualClock(NOW));

    expect([stamper.next(), stamper.next(), stamper.next()]).toEqual([
      iso(NOW),
      iso(NOW + 1),
      iso(NOW + 2),
    ]);
  });

  it('follows the clock again once it passes the last stamp', () => {
    const clock = manualClock(NOW);
    const stamper = createStamper(clock);
    stamper.next();
    clock.advance(10_000);

    expect(stamper.next()).toBe(iso(NOW + 10_000));
  });

  it('stamps after the record it replaces, even when that came from a faster clock', () => {
    const stamper = createStamper(manualClock(NOW));
    const fromAnotherDevice = iso(NOW + 120_000);

    expect(stamper.next(fromAnotherDevice)).toBe(iso(NOW + 120_001));
    expect(stamper.next()).toBe(iso(NOW + 120_002));
  });

  it('starts after a seed stamp, for example one read back after a restart', () => {
    const stamper = createStamper(manualClock(NOW - 1000), iso(NOW));

    expect(stamper.next()).toBe(iso(NOW + 1));
  });
});

// Review M3, PRD 3.7: `+1 ms` protects against small clock skew only. A known stamp more than a
// day ahead of the clock (a far-future `updatedAt` from a file, or a clock that was wrong for a
// while) is ignored with a warning, so it cannot push every later stamp into the future.
describe('stamps and large clock skew (review M3)', () => {
  const DAY_MS = 24 * 60 * 60_000;

  it('ignores a known stamp more than a day ahead of the clock', () => {
    expect(nextStamp(NOW, [iso(NOW + DAY_MS)])).toBe(iso(NOW + DAY_MS + 1));
    expect(nextStamp(NOW, [iso(NOW + DAY_MS + 1)])).toBe(iso(NOW));
    expect(nextStamp(NOW, ['9999-12-31T23:59:59.999Z', iso(NOW + 5)])).toBe(iso(NOW + 6));
  });

  it('keeps stamping at the clock after a far-future previous stamp, and warns once per stamp', () => {
    const logger = createLogger({ dev: false });
    const stamper = createStamper(manualClock(NOW), null, logger);

    expect(stamper.next('9999-12-31T23:59:59.999Z')).toBe(iso(NOW));
    expect(stamper.next()).toBe(iso(NOW + 1));
    const entries = logger.entries();
    expect(entries.map((entry) => entry.level)).toEqual(['warn']);
    expect(typeof entries[0]?.context?.aheadMs).toBe('number');
  });

  it('comes back to the clock after a clock that ran more than a day ahead is corrected', () => {
    const clock = manualClock(NOW + 3 * DAY_MS);
    const stamper = createStamper(clock);
    stamper.next();
    clock.set(NOW);

    expect(stamper.next()).toBe(iso(NOW));
  });

  it('never remembers a stamp that is not a valid date-time, so it cannot poison later stamps', () => {
    const endOfTime = Date.parse('9999-12-31T23:59:59.999Z');
    const clock = manualClock(endOfTime);
    const stamper = createStamper(clock);

    expect(stamper.next()).toBe('9999-12-31T23:59:59.999Z');
    expect(stamper.next()).toBe('9999-12-31T23:59:59.999Z');
    clock.set(NOW);
    expect(stamper.next()).toBe(iso(NOW));
  });
});
