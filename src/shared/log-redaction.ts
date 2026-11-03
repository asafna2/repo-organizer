// D35, ER-5: what the logger keeps and prints never holds a credential. Values under a key that
// names one are dropped, token-shaped strings are scrubbed from the message and from every
// string, and an entry holds copies, never the objects of the caller.
import type { LogContext } from './logger';

export const REDACTED = '[redacted]';

const SENSITIVE_KEY = /token|authorization|auth|secret|password|cookie/i;
const TOKEN_SHAPE = /(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}/g;
/** Nesting deeper than this, circular values included, is cut off. */
const MAX_DEPTH = 4;

export function scrubText(text: string): string {
  return text.replace(TOKEN_SHAPE, REDACTED);
}

function isPlainObject(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function redactValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    return scrubText(value);
  }
  if (typeof value === 'function') {
    return '[function]';
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (depth >= MAX_DEPTH) {
    return '[truncated]';
  }
  if (value instanceof Error) {
    return { ...redactRecord(value, depth), name: value.name, message: scrubText(value.message) };
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactValue(item, depth + 1));
  }
  return isPlainObject(value) ? redactRecord(value, depth) : textOf(value);
}

/** URLs, dates and other class instances keep their text form only. */
function textOf(value: { readonly toString: () => string }): string {
  return scrubText(value.toString());
}

function redactRecord(record: object, depth: number): LogContext {
  return Object.fromEntries(
    Object.entries(record).map(([key, item]: [string, unknown]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redactValue(item, depth + 1),
    ]),
  );
}

/** A redacted copy of `context`: the logger stores and prints this, never the original. */
export function redactContext(context: LogContext): LogContext {
  return redactRecord(context, 0);
}
