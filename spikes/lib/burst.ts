// Pure logic of S3: one record per toggle, and whether a run was decisive (HIGH-2).
// The content-creating secondary limit is about 80 per minute, so a run says "not
// counted" only when at least 81 mutations SUCCEEDED inside one 60 s window, with no
// rate-limit error, and a read-back shows the toggles really moved the repo.

import type { GqlResult } from './gh.ts';
import { describeFailure } from './gh.ts';

export const WINDOW_MS = 60_000;
export const DECISIVE_OK_IN_WINDOW = 81;
const RATE_LIMIT_TEXT = /rate limit|too quickly|abuse/i;

export type ToggleList = 'A' | 'B';

export type ToggleRecord = {
  readonly index: number;
  readonly list: ToggleList;
  readonly sentAt: number;
  readonly status: number;
  readonly ok: boolean;
  readonly error: string | null;
  readonly ms: number;
  readonly remaining: string | null;
  readonly used: string | null;
  readonly reset: string | null;
  readonly resource: string | null;
  readonly retryAfter: string | null;
  readonly limited: boolean;
};

export function toRecord(index: number, list: ToggleList, sentAt: number, res: GqlResult, ms: number): ToggleRecord {
  const error = res.ok ? null : describeFailure(res);
  const retryAfter = res.headers['retry-after'] ?? null;
  const rateLimited = res.errors.some((item) => item.type === 'RATE_LIMITED') || RATE_LIMIT_TEXT.test(error ?? '');
  return {
    index,
    list,
    sentAt,
    status: res.status,
    ok: res.ok,
    error,
    ms,
    remaining: res.headers['x-ratelimit-remaining'] ?? null,
    used: res.headers['x-ratelimit-used'] ?? null,
    reset: res.headers['x-ratelimit-reset'] ?? null,
    resource: res.headers['x-ratelimit-resource'] ?? null,
    retryAfter,
    limited: !res.ok && (res.status === 429 || retryAfter !== null || rateLimited),
  };
}

// A request that threw (timeout, network): status 0, counted as failed; the toggles stop.
export function thrownRecord(index: number, list: ToggleList, sentAt: number, message: string, ms: number): ToggleRecord {
  return {
    index, list, sentAt, status: 0, ok: false, error: message, ms,
    remaining: null, used: null, reset: null, resource: null, retryAfter: null, limited: RATE_LIMIT_TEXT.test(message),
  };
}

// Largest number of timestamps inside any window [t, t + windowMs).
export function maxInWindow(times: readonly number[], windowMs: number = WINDOW_MS): number {
  const sorted = times.toSorted((a, b) => a - b);
  return sorted.reduce((best, start, index) => Math.max(best, sorted.slice(index).filter((time) => time - start < windowMs).length), 0);
}

export const maxOkInWindow = (records: readonly ToggleRecord[]): number =>
  maxInWindow(records.filter((record) => record.ok).map((record) => record.sentAt));

// After the toggles, the repo must be in exactly the list of the last successful toggle;
// otherwise the toggles may have been no-ops. null when there is nothing to compare.
export function lastToggleHolds(records: readonly ToggleRecord[], inA: boolean | null, inB: boolean | null): boolean | null {
  const last = records.findLast((record) => record.ok);
  if (last === undefined || inA === null || inB === null) return null;
  return last.list === 'A' ? inA && !inB : inB && !inA;
}

export type Verdict = { readonly decisive: boolean; readonly line: string };

export function verdict(rateLimitHit: boolean, okInWindow: number, stateVerified: boolean | null): Verdict {
  if (rateLimitHit) {
    return { decisive: true, line: `decisive: yes (rate-limit error; ${okInWindow} successful mutations in the busiest 60 s) -> counted: 60/450` };
  }
  if (okInWindow >= DECISIVE_OK_IN_WINDOW && stateVerified === true) {
    return { decisive: true, line: `decisive: yes (${okInWindow} successful mutations within 60 s, no rate-limit error) -> not counted` };
  }
  const why = okInWindow < DECISIVE_OK_IN_WINDOW
    ? `only ${okInWindow} successful mutations within 60 s, ${DECISIVE_OK_IN_WINDOW} needed`
    : 'the read-back did not confirm that the toggles moved the repo';
  return { decisive: false, line: `not decisive (${why}, no rate-limit error) -> conservative 60/450` };
}

export function summarize(records: readonly ToggleRecord[], seconds: number, stateVerified: boolean | null): Readonly<Record<string, unknown>> {
  const firstLimited = records.find((record) => record.limited);
  const used = records.map((record) => Number(record.used)).filter(Number.isFinite);
  const okInWindow = maxOkInWindow(records);
  const result = verdict(firstLimited !== undefined, okInWindow, stateVerified);
  return {
    sent: records.length,
    ok: records.filter((record) => record.ok).length,
    failed: records.filter((record) => !record.ok).length,
    seconds,
    rateLimitHit: firstLimited !== undefined,
    firstLimitedIndex: firstLimited?.index ?? null,
    retryAfter: firstLimited?.retryAfter ?? null,
    pointsUsedDelta: used.length >= 2 ? (used.at(-1) ?? 0) - (used[0] ?? 0) : null,
    maxOkIn60s: okInWindow,
    stateVerified,
    decisive: result.decisive,
    verdict: result.line,
  };
}
