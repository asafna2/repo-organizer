// S6 (read only): do REST list responses carry node_id, parent, source, topics
// and private? Is a 304 (If-None-Match) counted against the primary limit, and
// is the ETag stable? Does `since` on /user/repos follow updated_at or pushed_at?
// Only presence flags, statuses and rate-limit deltas are printed or saved.

import type { Access, Client, HttpResult, TokenEnvName } from './lib/gh.ts';
import {
  collectPages, createClient, describeFailure, dig, formatTable, isRecord, out, pageItems, pagesTruncated, requireSameAccount,
  yesNo,
} from './lib/gh.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const STAR_TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_STARRING';
const REPOS_TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_REPOS_META';
const STARRED_PAGE_1 = '/user/starred?sort=created&direction=desc&per_page=100';
const STAR_ACCEPT = 'application/vnd.github.star+json';
const OWNED = '/user/repos?affiliation=owner&visibility=all&sort=pushed&direction=desc&per_page=100';
const FIELDS = ['node_id', 'parent', 'source', 'topics', 'private'] as const;
const MAX_PAGES = 30;

type Presence = 'all' | 'some' | 'none' | 'no items';
type Times = { readonly id: number; readonly updated: number; readonly pushed: number };

function plan(): readonly string[] {
  return [
    'Read only: check that both tokens belong to one account (viewer ids are compared, never printed; different',
    '  accounts stop the run, an account that cannot be read is only reported).',
    `Fields: GET ${STARRED_PAGE_1} (Accept: ${STAR_ACCEPT}) with ${STAR_TOKEN},`,
    `  and GET ${OWNED} with ${REPOS_TOKEN}.`,
    `  Record whether every item has: ${FIELDS.join(', ')} (and starred_at on starred items).`,
    `ETag: GET starred page 1 twice (is the ETag stable?), then again with If-None-Match.`,
    '  Record the status (304?) and the x-ratelimit-remaining delta of the 200 and of the 304.',
    `since: read all owned repositories (at most ${MAX_PAGES} pages), pick a cutoff where "updated_at > cutoff"`,
    '  and "pushed_at > cutoff" select different repositories, GET /user/repos with since=<cutoff>, and compare.',
    'Read only: no mutations. Repository names and counts are never printed or saved.',
  ];
}

function presence(objects: readonly unknown[], field: string): Presence {
  if (objects.length === 0) return 'no items';
  const count = objects.filter((item) => isRecord(item) && field in item).length;
  if (count === objects.length) return 'all';
  return count === 0 ? 'none' : 'some';
}

const bodyArray = (res: HttpResult): readonly unknown[] => (Array.isArray(res.body) ? (res.body as readonly unknown[]) : []);

async function fieldCheck(star: Client, repos: Client): Promise<Readonly<Record<string, unknown>>> {
  const starred = await star.rest('GET', STARRED_PAGE_1, { accept: STAR_ACCEPT });
  const owned = await repos.rest('GET', OWNED);
  const starredRepos = bodyArray(starred).map((item) => dig(item, 'repo'));
  return {
    starredStatus: starred.status,
    ownedStatus: owned.status,
    starredAt: presence(bodyArray(starred), 'starred_at'),
    starred: Object.fromEntries(FIELDS.map((field) => [field, presence(starredRepos, field)])),
    owned: Object.fromEntries(FIELDS.map((field) => [field, presence(bodyArray(owned), field)])),
  };
}

const num = (value: string | undefined): number | null =>
  value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
const delta = (before: number | null, after: number | null): number | null =>
  before !== null && after !== null ? before - after : null;

async function etagCheck(client: Client): Promise<Readonly<Record<string, unknown>>> {
  const options = { accept: STAR_ACCEPT };
  const first = await client.rest('GET', STARRED_PAGE_1, options);
  const second = await client.rest('GET', STARRED_PAGE_1, options);
  const etag = second.headers.etag;
  if (etag === undefined) return { etagPresent: false, status: second.status };
  const conditional = await client.rest('GET', STARRED_PAGE_1, { ...options, headers: { 'If-None-Match': etag } });
  const sameWindow = first.headers['x-ratelimit-reset'] === conditional.headers['x-ratelimit-reset'];
  const remaining = (res: HttpResult): number | null => num(res.headers['x-ratelimit-remaining']);
  const deltaFor304 = delta(remaining(second), remaining(conditional));
  return {
    etagPresent: true,
    etagStable: first.headers.etag === etag,
    conditionalStatus: conditional.status,
    notModified: conditional.status === 304,
    remainingDeltaFor200: delta(remaining(first), remaining(second)),
    remainingDeltaFor304: deltaFor304,
    sameRateWindow: sameWindow,
    counted304: conditional.status === 304 && sameWindow && deltaFor304 !== null ? deltaFor304 > 0 : null,
  };
}

function toTimes(items: readonly unknown[]): readonly Times[] {
  return items.flatMap((item) => {
    const id = dig(item, 'id');
    const updated = Date.parse(String(dig(item, 'updated_at') ?? ''));
    const pushedRaw = dig(item, 'pushed_at');
    const pushed = typeof pushedRaw === 'string' ? Date.parse(pushedRaw) : Number.NEGATIVE_INFINITY;
    return typeof id === 'number' && Number.isFinite(updated) ? [{ id, updated, pushed }] : [];
  });
}

const sortedIds = (repos: readonly Times[]): readonly number[] => repos.map((repo) => repo.id).toSorted((a, b) => a - b);
const idsAfter = (repos: readonly Times[], cutoff: number, key: 'updated' | 'pushed'): readonly number[] =>
  sortedIds(repos.filter((repo) => repo[key] > cutoff));
const sameIds = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

// A whole-second cutoff that equals no timestamp and separates the two meanings.
function pickCutoff(repos: readonly Times[]): number | null {
  const stamps = [...new Set(repos.flatMap((repo) => [repo.updated, repo.pushed]).filter(Number.isFinite))];
  const candidates = stamps.map((stamp) => stamp + 1000).toSorted((a, b) => b - a);
  const clean = (cutoff: number): boolean => repos.every((repo) => repo.updated !== cutoff && repo.pushed !== cutoff);
  const separates = (cutoff: number): boolean =>
    !sameIds(idsAfter(repos, cutoff, 'updated'), idsAfter(repos, cutoff, 'pushed'));
  return candidates.find((cutoff) => clean(cutoff) && separates(cutoff)) ?? null;
}

async function sinceCheck(client: Client): Promise<Readonly<Record<string, unknown>>> {
  const all = await collectPages(client, OWNED, {}, MAX_PAGES);
  const failedPage = all.find((page) => !page.ok);
  if (failedPage !== undefined) return { result: 'inconclusive', reason: describeFailure(failedPage) };
  if (pagesTruncated(all)) return { result: 'inconclusive', reason: 'page cap hit' };
  const repos = toTimes(pageItems(all));
  const cutoff = pickCutoff(repos);
  if (cutoff === null) return { result: 'inconclusive', reason: 'no cutoff separates updated_at from pushed_at' };
  const since = new Date(cutoff).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const filtered = await collectPages(client, `${OWNED}&since=${encodeURIComponent(since)}`, {}, MAX_PAGES);
  const failedFiltered = filtered.find((page) => !page.ok);
  if (failedFiltered !== undefined) return { result: 'inconclusive', reason: describeFailure(failedFiltered) };
  const got = sortedIds(toTimes(pageItems(filtered)));
  if (sameIds(got, idsAfter(repos, cutoff, 'updated'))) return { result: 'updated_at', reason: null };
  return sameIds(got, idsAfter(repos, cutoff, 'pushed')) ? { result: 'pushed_at', reason: null } : { result: 'neither', reason: null };
}

function print(fields: Readonly<Record<string, unknown>>, etag: Readonly<Record<string, unknown>>, since: Readonly<Record<string, unknown>>): void {
  out('S6 results:');
  out(`  HTTP status: /user/starred ${String(fields.starredStatus)}, /user/repos ${String(fields.ownedStatus)}`);
  const rows = FIELDS.map((field) => [field, String(dig(fields, 'starred', field)), String(dig(fields, 'owned', field))]);
  formatTable(['field', '/user/starred (repo)', '/user/repos'], rows).forEach((line) => out(`  ${line}`));
  out(`  starred_at on starred items: ${String(fields.starredAt)}`);
  const etagLine = etag.etagPresent === true
    ? `stable ${yesNo(etag.etagStable as boolean)}, If-None-Match -> HTTP ${String(etag.conditionalStatus)}`
    : `no ETag (HTTP ${String(etag.status)})`;
  out(`  ETag on starred page 1: ${etagLine}`);
  out(`  x-ratelimit-remaining delta: 200 -> ${String(etag.remainingDeltaFor200 ?? 'unknown')}, 304 -> ${String(etag.remainingDeltaFor304 ?? 'unknown')}`);
  out(`  304 counted against the primary limit: ${yesNo(etag.counted304 as boolean | null | undefined)}`);
  out(`  since on /user/repos follows: ${String(since.result)}${since.reason ? ` (${String(since.reason)})` : ''}`);
}

async function execute(_ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const star = createClient(STAR_TOKEN, access);
  const repos = createClient(REPOS_TOKEN, access);
  await requireSameAccount([star, repos], false);
  const fields = await fieldCheck(star, repos);
  const etag = await etagCheck(star);
  const since = await sinceCheck(repos);
  print(fields, etag, since);
  return { fields, etag, since };
}

await runSpike({
  id: 's6-rest-fields-etag',
  title: 'S6: REST list fields, 304 cost and ETag stability, and the meaning of since (read only)',
  env: () => [STAR_TOKEN, REPOS_TOKEN],
  plan,
  execute,
});
