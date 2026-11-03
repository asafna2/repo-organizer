import { describe, expect, it } from 'vitest';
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
