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

// Token-shaped strings are built at runtime, so no scanner finds a token in this file.
const CLASSIC_TOKEN = ['gh', 'p_'].join('') + 'A1b2C3d4E5'.repeat(4);
const FINE_GRAINED_TOKEN = ['github', '_pat_'].join('') + '11AbC_dEf2'.repeat(6);

describe('createLogger redaction', () => {
  it('drops the values of keys that name a credential', () => {
    const log = createLogger({ dev: false });

    log.error('failed', {
      token: 'x',
      Authorization: 'x',
      authHeader: 'x',
      clientSecret: 'x',
      password: 'x',
      setCookie: 'x',
      repo: 'example-org/example-repo',
      status: 401,
    });

    expect(log.entries()[0]?.context).toEqual({
      token: '[redacted]',
      Authorization: '[redacted]',
      authHeader: '[redacted]',
      clientSecret: '[redacted]',
      password: '[redacted]',
      setCookie: '[redacted]',
      repo: 'example-org/example-repo',
      status: 401,
    });
  });

  it('scrubs token-shaped strings from the message and from every string value', () => {
    const log = createLogger({ dev: false });

    log.warn(`Request with ${CLASSIC_TOKEN} failed`, {
      url: `https://api.example.test/?q=${FINE_GRAINED_TOKEN}`,
      list: [CLASSIC_TOKEN, 'plain'],
      request: { headers: { accept: 'json', authorization: CLASSIC_TOKEN } },
      error: new Error(`Bad credentials ${CLASSIC_TOKEN}`),
    });

    const entry = log.entries()[0];
    expect(entry?.message).toBe('Request with [redacted] failed');
    expect(entry?.context).toEqual({
      url: 'https://api.example.test/?q=[redacted]',
      list: ['[redacted]', 'plain'],
      request: { headers: { accept: 'json', authorization: '[redacted]' } },
      error: { name: 'Error', message: 'Bad credentials [redacted]' },
    });
    expect(JSON.stringify(log.entries())).not.toMatch(/A1b2C3d4E5|11AbC_dEf2/);
  });

  it('keeps short look-alikes, which are not tokens', () => {
    const log = createLogger({ dev: false });
    const short = ['gh', 'p_'].join('') + 'short';

    log.info(short, { note: short });

    expect(log.entries()[0]).toMatchObject({ message: short, context: { note: short } });
  });

  it('keeps copies, never the objects of the caller', () => {
    const log = createLogger({ dev: false });
    const context = { repo: 'example-org/example-repo', nested: { count: 1 }, list: [1, 2] };

    log.info('copied', context);

    const stored = log.entries()[0]?.context;
    expect(stored).toEqual(context);
    expect(stored).not.toBe(context);
    expect(stored?.['nested']).not.toBe(context.nested);
    expect(stored?.['list']).not.toBe(context.list);
  });

  it('turns functions, class instances and deep or circular values into safe text', () => {
    const log = createLogger({ dev: false });
    const circular = {
      get self(): unknown {
        return circular;
      },
    };

    log.info('odd values', {
      callback: () => 1,
      url: new URL(`https://example.invalid/?t=${CLASSIC_TOKEN}`),
      circular,
    });

    expect(log.entries()[0]?.context).toEqual({
      callback: '[function]',
      url: 'https://example.invalid/?t=[redacted]',
      circular: { self: { self: { self: '[truncated]' } } },
    });
  });

  it('prints only the redacted entry in DEV', () => {
    const sink = spySink();
    const log = createLogger({ dev: true, sink });

    log.error(`Token ${CLASSIC_TOKEN}`, { token: CLASSIC_TOKEN });

    expect(sink.error).toHaveBeenCalledWith('Token [redacted]', { token: '[redacted]' });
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
