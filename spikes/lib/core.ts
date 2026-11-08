// Generic helpers for the Phase 0 spikes: errors, redaction, output and
// small immutable state holders. Re-exported by gh.ts; imports nothing local.

export const TOKEN_ENV_NAMES = [
  'SPIKE_TOKEN_FG_STARRING',
  'SPIKE_TOKEN_FG_ALL_ACCOUNT',
  'SPIKE_TOKEN_FG_REPOS_PUBLIC',
  'SPIKE_TOKEN_FG_REPOS_META',
  'SPIKE_TOKEN_FG_REPOS_CONTENTS',
  'SPIKE_TOKEN_FG_GISTS',
  'SPIKE_TOKEN_CLASSIC_USER',
] as const;
export type TokenEnvName = (typeof TOKEN_ENV_NAMES)[number];
export const TEST_REPO_ENV = 'SPIKE_TEST_REPO';

export class SpikeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpikeError';
  }
}

export class UsageError extends SpikeError {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Safe deep read of untrusted JSON: dig(body, 'files', name, 'size').
export function dig(value: unknown, ...keys: readonly (string | number)[]): unknown {
  return keys.reduce<unknown>(
    (acc, key) => (typeof acc === 'object' && acc !== null ? (acc as Record<string, unknown>)[key] : undefined),
    value,
  );
}

// ---------- redaction and output ----------

const SECRET_PATTERNS: readonly RegExp[] = [
  /github_pat_[A-Za-z0-9_]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{10,}/g,
  /\b(Bearer|token)\s+[A-Za-z0-9._-]{20,}/gi,
];

function secretValues(): readonly string[] {
  return TOKEN_ENV_NAMES.map((name) => (process.env[name] ?? '').trim()).filter((value) => value.length >= 20);
}

// Removes token values (exact values from the environment, and token-shaped strings).
export function redact(text: string): string {
  const byValue = secretValues().reduce((acc, value) => acc.split(value).join('[REDACTED]'), text);
  return SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, '[REDACTED]'), byValue);
}

export function out(line = ''): void {
  process.stdout.write(`${redact(line)}\n`);
}

export function err(line: string): void {
  process.stderr.write(`${redact(line)}\n`);
}

export function yesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return 'unknown';
  return value ? 'yes' : 'no';
}

export function formatTable(headers: readonly string[], rows: readonly (readonly string[])[]): readonly string[] {
  const widths = headers.map((header, col) => Math.max(header.length, ...rows.map((row) => (row[col] ?? '').length)));
  const line = (cells: readonly string[]): string =>
    cells.map((cell, col) => cell.padEnd(widths[col] ?? 0)).join('  ').trimEnd();
  return [line(headers), ...rows.map(line)];
}

// ---------- small state holders (rebinding only, never mutation) ----------

export type Recorder = {
  readonly set: (key: string, value: unknown) => void;
  readonly snapshot: () => Readonly<Record<string, unknown>>;
};

export function createRecorder(): Recorder {
  let state: Readonly<Record<string, unknown>> = {};
  return {
    set: (key, value) => {
      state = { ...state, [key]: value };
    },
    snapshot: () => state,
  };
}

export type IdSet = {
  readonly add: (id: string) => void;
  readonly remove: (id: string) => void;
  readonly values: () => readonly string[];
};

export function createIdSet(): IdSet {
  let ids: readonly string[] = [];
  return {
    add: (id) => {
      ids = ids.includes(id) ? ids : [...ids, id];
    },
    remove: (id) => {
      ids = ids.filter((existing) => existing !== id);
    },
    values: () => ids,
  };
}

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// Runs fn over items one at a time (never parallel requests) and collects the results.
export async function sequential<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => Promise<R>,
): Promise<readonly R[]> {
  return items.reduce<Promise<readonly R[]>>(async (previous, item, index) => {
    const done = await previous;
    return [...done, await fn(item, index)];
  }, Promise.resolve([]));
}
