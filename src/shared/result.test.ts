import { describe, expect, it, vi } from 'vitest';
import {
  andThen,
  err,
  isErr,
  isOk,
  map,
  mapErr,
  ok,
  tryCatch,
  tryCatchAsync,
  unwrapOr,
  type ApiResponse,
  type Result,
} from './result';

const toMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';

describe('ok and err', () => {
  it('build the two shapes of a result', () => {
    expect(ok(42)).toEqual({ success: true, data: 42 });
    expect(err('Not found.')).toEqual({ success: false, error: 'Not found.' });
  });

  it('fit the ApiResponse shape with a string error', () => {
    const responses: readonly ApiResponse<number>[] = [ok(1), err('The request failed.')];

    expect(responses.map((response) => response.success)).toEqual([true, false]);
  });
});

describe('isOk and isErr', () => {
  it('tell the two shapes apart and narrow the type', () => {
    const good: Result<number> = ok(1);
    const bad: Result<number> = err('nope');

    expect(isOk(good)).toBe(true);
    expect(isErr(good)).toBe(false);
    expect(isOk(bad)).toBe(false);
    expect(isErr(bad)).toBe(true);
    if (isOk(good)) {
      expect(good.data + 1).toBe(2);
    }
    if (isErr(bad)) {
      expect(bad.error.toUpperCase()).toBe('NOPE');
    }
  });
});

describe('map and mapErr', () => {
  it('map transforms the data of a success only', () => {
    const double = vi.fn((value: number) => value * 2);

    expect(map(ok(21), double)).toEqual(ok(42));
    expect(map(err('broken'), double)).toEqual(err('broken'));
    expect(double).toHaveBeenCalledTimes(1);
  });

  it('mapErr transforms the error of a failure only', () => {
    const wrap = vi.fn((message: string) => ({ code: 'E_WRAPPED', message }));

    expect(mapErr(err('broken'), wrap)).toEqual(err({ code: 'E_WRAPPED', message: 'broken' }));
    expect(mapErr(ok(1), wrap)).toEqual(ok(1));
    expect(wrap).toHaveBeenCalledTimes(1);
  });
});

describe('andThen', () => {
  const parsePositive = (value: number): Result<number> =>
    value > 0 ? ok(value) : err('The value must be positive.');

  it('chains a step that can fail', () => {
    expect(andThen(ok(3), parsePositive)).toEqual(ok(3));
    expect(andThen(ok(-3), parsePositive)).toEqual(err('The value must be positive.'));
  });

  it('skips the step after a failure', () => {
    const step = vi.fn(parsePositive);

    expect(andThen(err('earlier failure'), step)).toEqual(err('earlier failure'));
    expect(step).not.toHaveBeenCalled();
  });
});

describe('unwrapOr', () => {
  it('returns the data of a success or the fallback of a failure', () => {
    expect(unwrapOr(ok('value'), 'fallback')).toBe('value');
    expect(unwrapOr(err('broken'), 'fallback')).toBe('fallback');
  });
});

describe('tryCatch', () => {
  it('wraps a returned value in a success', () => {
    expect(tryCatch(() => JSON.parse('{"a":1}') as unknown, toMessage)).toEqual(ok({ a: 1 }));
  });

  it('turns a thrown error into a failure through the mapper', () => {
    const result = tryCatch(
      () => JSON.parse('{oops') as unknown,
      () => 'The file is not JSON.',
    );

    expect(result).toEqual(err('The file is not JSON.'));
  });

  it('passes the thrown value to the mapper', () => {
    const mapper = vi.fn(toMessage);
    const failure = new Error('boom');

    tryCatch(() => {
      throw failure;
    }, mapper);

    expect(mapper).toHaveBeenCalledWith(failure);
  });
});

describe('tryCatchAsync', () => {
  it('wraps a resolved value in a success', async () => {
    await expect(tryCatchAsync(() => Promise.resolve(7), toMessage)).resolves.toEqual(ok(7));
  });

  it('turns a rejection into a failure', async () => {
    const result = await tryCatchAsync(() => Promise.reject(new Error('offline')), toMessage);

    expect(result).toEqual(err('offline'));
  });

  it('turns a synchronous throw inside the function into a failure', async () => {
    const result = await tryCatchAsync((): Promise<number> => {
      throw new Error('thrown before the promise');
    }, toMessage);

    expect(result).toEqual(err('thrown before the promise'));
  });
});
