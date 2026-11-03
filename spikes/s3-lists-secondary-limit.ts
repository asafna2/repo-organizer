// S3: do Lists mutations count against the content-creating secondary limit
// (about 80 per minute and 500 per hour)? Phase A (default): at most 20
// mutations in total, one toggle per second. Phase B (--burst, executed only
// with --confirm and the user's explicit approval): 85 toggles in about a minute.
// Toggles use the union of your existing lists, so your own lists are never touched.

import type { Access, CliArgs, Client, GqlResult, IdSet } from './lib/gh.ts';
import {
  createClient, createIdSet, createRecorder, describeFailure, dig, isRecord, messageOf, out, readTestRepo, sleep,
  SpikeError, TEST_REPO_ENV, tokenFlag, yesNo,
} from './lib/gh.ts';
import {
  CLEANUP_HINT, createList, deleteTracked, listsContaining, requireFreeSlots, resolveRepo, restoreStar, setItemLists,
  spikeListName,
} from './lib/lists.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

type Phase = { readonly name: 'A' | 'B'; readonly toggles: number; readonly intervalMs: number };
const PHASE_A: Phase = { name: 'A', toggles: 17, intervalMs: 1000 };
const PHASE_B: Phase = { name: 'B', toggles: 85, intervalMs: 700 };
const PHASE_A_MAX_MUTATIONS = 20;
const MAX_WAIT_S = 120;
const RATE_LIMIT_QUERY = 'query { rateLimit { cost remaining resetAt limit used } }';
const RATE_LIMIT_TEXT = /rate limit|too quickly|abuse/i;

const listsEnv = (args: CliArgs) => tokenFlag(args, 'lists-token', 'SPIKE_TOKEN_CLASSIC_USER');
const starEnv = (args: CliArgs) => tokenFlag(args, 'star-token', 'SPIKE_TOKEN_FG_STARRING');
const phaseOf = (args: CliArgs): Phase => (args.flags.burst === true ? PHASE_B : PHASE_A);

type ToggleRecord = {
  readonly index: number;
  readonly op: 'add' | 'remove';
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

// Upper bound of mutations for a phase: 1 create, the toggles, 1 delete, 1 star restore.
function mutationBudget(phase: Phase): number {
  const total = 1 + phase.toggles + 1 + 1;
  if (phase.name === 'A' && total > PHASE_A_MAX_MUTATIONS) {
    throw new SpikeError(`Phase A would plan ${total} mutations; the limit is ${PHASE_A_MAX_MUTATIONS}.`);
  }
  return total;
}

function plan(ctx: SpikeContext): readonly string[] {
  const phase = phaseOf(ctx.args);
  const lists = listsEnv(ctx.args);
  const star = starEnv(ctx.args);
  return [
    ...(phase.name === 'B' ? ['WARNING: phase B sends 85 mutations in about a minute. Run it only with explicit approval.'] : []),
    `Read only: resolve ${TEST_REPO_ENV}=${readTestRepo().fullName} (${star}); find which of your lists contain it (${lists});`,
    '  stop if none of the 32 list slots is free.',
    'Read only: rateLimit { cost remaining resetAt limit used }.',
    `createUserList "${spikeListName('s3', ctx.runId)}" with isPrivate: true (${lists}).`,
    `Phase ${phase.name}: ${phase.toggles} sequential toggles of updateUserListsForItem(test repo), one every ${phase.intervalMs} ms,`,
    '  alternating [your existing lists + the spike list] and [your existing lists].',
    '  Each toggle records HTTP status, errors, x-ratelimit-* and retry-after. Stops at the first rate-limit error.',
    'Read only: rateLimit again.',
    `finally: after a rate-limit error, wait for retry-after (at most ${MAX_WAIT_S} s); deleteUserList;`,
    `  restore the star state of the test repo (${star}).`,
    `Mutations planned: at most ${mutationBudget(phase)} (1 create, ${phase.toggles} toggles, 1 delete, 1 star restore if needed).`,
    ...(phase.name === 'A' ? ['Phase B is not planned (it needs --burst --confirm and explicit approval).'] : []),
  ];
}

function toRecord(index: number, add: boolean, res: GqlResult, ms: number): ToggleRecord {
  const error = res.ok ? null : describeFailure(res);
  const retryAfter = res.headers['retry-after'] ?? null;
  const rateLimited = res.errors.some((item) => item.type === 'RATE_LIMITED') || RATE_LIMIT_TEXT.test(error ?? '');
  return {
    index,
    op: add ? 'add' : 'remove',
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

async function runToggles(client: Client, itemId: string, existing: readonly string[], listId: string, phase: Phase): Promise<readonly ToggleRecord[]> {
  const start = Date.now();
  const step = async (done: readonly ToggleRecord[]): Promise<readonly ToggleRecord[]> => {
    const index = done.length;
    if (index >= phase.toggles || done.some((record) => record.limited)) return done;
    await sleep(Math.max(0, start + index * phase.intervalMs - Date.now()));
    const add = index % 2 === 0;
    const sentAt = Date.now();
    const res = await setItemLists(client, itemId, add ? [...existing, listId] : existing);
    return step([...done, toRecord(index, add, res, Date.now() - sentAt)]);
  };
  return step([]);
}

function summarize(records: readonly ToggleRecord[], startedAt: number): Readonly<Record<string, unknown>> {
  const firstLimited = records.find((record) => record.limited);
  const used = records.map((record) => Number(record.used)).filter(Number.isFinite);
  return {
    sent: records.length,
    ok: records.filter((record) => record.ok).length,
    failed: records.filter((record) => !record.ok).length,
    seconds: Math.round((Date.now() - startedAt) / 1000),
    rateLimitHit: firstLimited !== undefined,
    firstLimitedIndex: firstLimited?.index ?? null,
    retryAfter: firstLimited?.retryAfter ?? null,
    pointsUsedDelta: used.length >= 2 ? (used.at(-1) ?? 0) - (used[0] ?? 0) : null,
  };
}

async function readRateLimit(client: Client): Promise<unknown> {
  const res = await client.graphql(RATE_LIMIT_QUERY);
  return res.ok ? dig(res.data, 'rateLimit') : { error: describeFailure(res) };
}

async function requireList(client: Client, created: IdSet, runId: string): Promise<string> {
  const made = await createList(client, spikeListName('s3', runId), 'zz-spike S3', created);
  if (made.id === null) throw new SpikeError(`createUserList failed: ${made.outcome.detail ?? ''}`);
  return made.id;
}

async function waitIfLimited(summary: unknown): Promise<void> {
  if (!isRecord(summary) || summary.rateLimitHit !== true) return;
  const seconds = Math.min(Number(summary.retryAfter) || 60, MAX_WAIT_S);
  out(`Rate limit hit; waiting ${seconds} s before cleanup.`);
  await sleep(seconds * 1000);
}

function printSummary(phase: Phase, summary: unknown): void {
  out(`S3 phase ${phase.name} results:`);
  if (!isRecord(summary)) {
    out('  no toggles completed');
    return;
  }
  out(`  toggles sent ${String(summary.sent)}, ok ${String(summary.ok)}, failed ${String(summary.failed)}, in ${String(summary.seconds)} s`);
  out(`  rate-limit error: ${yesNo(summary.rateLimitHit as boolean)}${summary.rateLimitHit === true ? ` at toggle ${String(summary.firstLimitedIndex)}` : ''}`);
  out(`  GraphQL points used during the toggles (x-ratelimit-used delta): ${String(summary.pointsUsedDelta ?? 'unknown')}`);
  if (phase.name === 'A') out('  Phase A stays under 80 per minute; without phase B the answer stays "not decisive".');
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const phase = phaseOf(ctx.args);
  const lists = createClient(listsEnv(ctx.args), access);
  const star = createClient(starEnv(ctx.args), access);
  const target = await resolveRepo(star, readTestRepo());
  const existing = await listsContaining(lists, target.id);
  await requireFreeSlots(lists, 1);
  const rec = createRecorder();
  const created = createIdSet();
  rec.set('phase', phase.name);
  try {
    rec.set('rateLimitBefore', await readRateLimit(lists));
    const listId = await requireList(lists, created, ctx.runId);
    const startedAt = Date.now();
    const toggles = await runToggles(lists, target.id, existing, listId, phase);
    rec.set('toggles', toggles);
    rec.set('summary', summarize(toggles, startedAt));
    rec.set('rateLimitAfter', await readRateLimit(lists));
  } catch (error) {
    rec.set('aborted', messageOf(error));
  } finally {
    await waitIfLimited(rec.snapshot().summary);
    const cleanup = await deleteTracked([lists], created);
    const restored = await restoreStar(star, target.id, target.viewerHasStarred);
    rec.set('cleanup', { listsRemaining: cleanup.remaining, starRestored: restored.restored, starDetail: restored.detail });
    out(`Cleanup: zz-spike lists left: ${cleanup.remaining}; star state restored: ${restored.restored ? 'yes' : 'NO'}`);
    if (cleanup.remaining > 0 || !restored.restored) out(`  ${CLEANUP_HINT} ${restored.detail ?? ''}`.trimEnd());
  }
  printSummary(phase, rec.snapshot().summary);
  return rec.snapshot();
}

await runSpike({
  id: 's3-lists-secondary-limit',
  title: 'S3: do Lists mutations count against the content-creating secondary limit?',
  flags: { burst: { type: 'boolean' }, 'lists-token': { type: 'string' }, 'star-token': { type: 'string' } },
  flagHelp: [
    '--burst               Phase B: 85 toggles in about a minute. Executes only with --confirm, after explicit approval.',
    '--lists-token <NAME>  Token variable for Lists calls (default SPIKE_TOKEN_CLASSIC_USER; use what S1 found).',
    '--star-token <NAME>   Token variable for star calls (default SPIKE_TOKEN_FG_STARRING).',
  ],
  env: (args) => [listsEnv(args), starEnv(args), TEST_REPO_ENV],
  plan,
  execute,
});
