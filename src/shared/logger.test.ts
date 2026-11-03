import { describe, expect, it, vi } from 'vitest';
import { LOG_CAPACITY, createLogger, logger, type LogSink } from './logger';
import { manualClock } from './time/clock';

const START = Date.UTC(2026, 10, 3, 9, 30, 0);

function spySink(): LogSink {
  return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

describe('createLogger', () => {
  it('writes nothing to the sink outside DEV but still records every entry', () => {
    const sink = spySink();
    const log = createLogger({ dev: false, sink });

    log.debug('d');
    log.info('i');
    log.warn('w');
    log.error('e', { code: 'E_TEST' });

    expect(sink.debug).not.toHaveBeenCalled();
    expect(sink.info).not.toHaveBeenCalled();
    expect(sink.warn).not.toHaveBeenCalled();
    expect(sink.error).not.toHaveBeenCalled();
    expect(log.entries().map((entry) => entry.level)).toEqual(['debug', 'info', 'warn', 'error']);
  });

  it('writes each level to the matching sink method in DEV', () => {
    const sink = spySink();
    const log = createLogger({ dev: true, sink });

    log.debug('plain');
    log.info('with context', { repo: 'example-org/example-repo' });
    log.warn('careful');
    log.error('broken', { status: 500 });

    expect(sink.debug).toHaveBeenCalledWith('plain');
    expect(sink.info).toHaveBeenCalledWith('with context', { repo: 'example-org/example-repo' });
    expect(sink.warn).toHaveBeenCalledWith('careful');
    expect(sink.error).toHaveBeenCalledWith('broken', { status: 500 });
  });

  it('stays silent in DEV when no sink is given', () => {
    const log = createLogger({ dev: true });

    expect(() => {
      log.info('nobody listens');
    }).not.toThrow();
    expect(log.entries()).toHaveLength(1);
  });

  it('records level, message, timestamp and context', () => {
    const clock = manualClock(START);
    const log = createLogger({ dev: false, clock });

    log.info('first');
    clock.advance(250);
    log.warn('second', { attempt: 2 });

    expect(log.entries()).toEqual([
      { level: 'info', message: 'first', timestamp: START },
      { level: 'warn', message: 'second', timestamp: START + 250, context: { attempt: 2 } },
    ]);
  });

  it('keeps only the newest 200 entries in its ring buffer', () => {
    const log = createLogger({ dev: false });

    Array.from({ length: LOG_CAPACITY + 5 }, (_, index) => `entry ${index}`).forEach((message) => {
      log.info(message);
    });

    const entries = log.entries();
    expect(LOG_CAPACITY).toBe(200);
    expect(entries).toHaveLength(200);
    expect(entries[0]?.message).toBe('entry 5');
    expect(entries.at(-1)?.message).toBe('entry 204');
  });

  it('honours a custom capacity', () => {
    const log = createLogger({ dev: false, capacity: 2 });

    log.info('a');
    log.info('b');
    log.info('c');

    expect(log.entries().map((entry) => entry.message)).toEqual(['b', 'c']);
  });

  it('works with a capacity of one', () => {
    const log = createLogger({ dev: false, capacity: 1 });

    log.info('a');
    log.info('b');

    expect(log.entries().map((entry) => entry.message)).toEqual(['b']);
  });

  it('rejects a capacity that is not a positive integer', () => {
    expect(() => createLogger({ dev: false, capacity: 0 })).toThrow(RangeError);
    expect(() => createLogger({ dev: false, capacity: 1.5 })).toThrow(RangeError);
  });

  it('returns snapshots that later logging does not change', () => {
    const log = createLogger({ dev: false });
    log.info('before');

    const snapshot = log.entries();
    log.info('after');

    expect(snapshot).toHaveLength(1);
    expect(log.entries()).toHaveLength(2);
  });

  it('clears the buffer', () => {
    const log = createLogger({ dev: false });
    log.info('a');

    log.clear();

    expect(log.entries()).toEqual([]);
  });
});

describe('logger', () => {
  it('is the shared instance, which prints through the console in DEV', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    logger.info('shared instance');

    expect(import.meta.env.DEV).toBe(true);
    expect(info).toHaveBeenCalledWith('shared instance');
    expect(logger.entries().at(-1)?.message).toBe('shared instance');
  });
});
