// Typed results for operations that can fail (ER-4): `{ success, data }` or `{ success, error }`.
// Callers branch on `success` instead of catching. Error values must be safe to show or log:
// map raw failures to user-friendly messages that never contain a token.

export interface Ok<T> {
  readonly success: true;
  readonly data: T;
}

export interface Err<E> {
  readonly success: false;
  readonly error: E;
}

export type Result<T, E = string> = Ok<T> | Err<E>;

/** The project-wide response shape: a result whose error is a user-facing message. */
export type ApiResponse<T> = Result<T>;

export function ok<T>(data: T): Ok<T> {
  return { success: true, data };
}

export function err<E>(error: E): Err<E> {
  return { success: false, error };
}

export function isOk<T, E>(result: Result<T, E>): result is Ok<T> {
  return result.success;
}

export function isErr<T, E>(result: Result<T, E>): result is Err<E> {
  return !result.success;
}

export function map<T, U, E>(result: Result<T, E>, transform: (data: T) => U): Result<U, E> {
  return result.success ? ok(transform(result.data)) : result;
}

export function mapErr<T, E, F>(result: Result<T, E>, transform: (error: E) => F): Result<T, F> {
  return result.success ? result : err(transform(result.error));
}

export function andThen<T, U, E>(
  result: Result<T, E>,
  next: (data: T) => Result<U, E>,
): Result<U, E> {
  return result.success ? next(result.data) : result;
}

export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.success ? result.data : fallback;
}

export function tryCatch<T, E>(run: () => T, toError: (thrown: unknown) => E): Result<T, E> {
  try {
    return ok(run());
  } catch (thrown) {
    return err(toError(thrown));
  }
}

export async function tryCatchAsync<T, E>(
  run: () => Promise<T>,
  toError: (thrown: unknown) => E,
): Promise<Result<T, E>> {
  try {
    return ok(await run());
  } catch (thrown) {
    return err(toError(thrown));
  }
}
