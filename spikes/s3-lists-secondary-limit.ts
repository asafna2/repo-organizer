// S3: do Lists mutations count against the content-creating secondary limit
// (about 80 per minute and 500 per hour)? Phase A (default): at most 20 mutations
// in total, one toggle per second. Phase B (--burst, executed only with --confirm and
// the user's explicit approval): 85 toggles in under a minute. Each toggle adds the
// test repo to one of two private spike lists in turn (A, B), so every request is an
// add. Preconditions: the repo is not starred and in none of your lists; your
// existing lists (none) are still sent in every listIds as a second layer.

import type { Access, CliArgs, Client, IdSet, Recorder } from './lib/gh.ts';
import {
  createClient, createIdSet, createRecorder, describeFailure, dig, isRecord, messageOf, out, readTestRepo,
  requireSameAccount, sleep, SpikeError, TEST_REPO_ENV, tokenFlag, yesNo,
} from './lib/gh.ts';
import type { RepoState } from './lib/lists.ts';
import {
  createList, listHasItem, requireCleanTestRepo, requireSeesList, resolveRepo, setItemLists, SETTLE_MS, spikeListName,
} from './lib/lists.ts';
import type { ToggleList, ToggleRecord } from './lib/burst.ts';
import { DECISIVE_OK_IN_WINDOW, lastToggleHolds, summarize, thrownRecord, toRecord } from './lib/burst.ts';
import type { AbortFlag } from './lib/recovery.ts';
import {
  createAbortFlag, deleteTrackedWithRetries, manualSteps, printCleanup, printStarBefore, restoreStarConfirmed,
} from './lib/recovery.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

type Phase = { readonly name: 'A' | 'B'; readonly toggles: number; readonly intervalMs: number };
const PHASE_A: Phase = { name: 'A', toggles: 15, intervalMs: 1000 };
// 85 requests in about 51 s, so even with slow answers 81 can fit in one 60 s window.
const PHASE_B: Phase = { name: 'B', toggles: 85, intervalMs: 600 };
const PHASE_A_MAX_MUTATIONS = 20;
const MAX_WAIT_S = 120;
const RATE_LIMIT_QUERY = 'query { rateLimit { cost remaining resetAt limit used } }';

const listsEnv = (args: CliArgs) => tokenFlag(args, 'lists-token', 'SPIKE_TOKEN_CLASSIC_USER');
const starEnv = (args: CliArgs) => tokenFlag(args, 'star-token', 'SPIKE_TOKEN_FG_STARRING');
const phaseOf = (args: CliArgs): Phase => (args.flags.burst === true ? PHASE_B : PHASE_A);

type Burst = {
  readonly lists: Client;
  readonly target: RepoState;
  readonly existing: readonly string[];
  readonly created: IdSet;
  readonly abort: AbortFlag;
  readonly rec: Recorder;
  readonly runId: string;
};

// Upper bound of mutations for a phase: 2 creates, the toggles, 2 deletes, 1 star restore.
function mutationBudget(phase: Phase): number {
  const total = 2 + phase.toggles + 2 + 1;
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
    ...(phase.name === 'B' ? ['WARNING: phase B sends 85 mutations in under a minute. Run it only with explicit approval.'] : []),
    'Read only: check that both tokens belong to one account (viewer ids are compared, never printed).',
    `Read only: resolve ${TEST_REPO_ENV}=${readTestRepo().fullName} (${star}); print "Test repo star state before: ...".`,
    `Read only, stop with "Nothing was changed" unless the test repo is not starred, is in none of your lists (${lists}),`,
    '  and 2 of the 32 list slots are free.',
    'Read only: rateLimit { cost remaining resetAt limit used }.',
    `createUserList "${spikeListName('s3', 'a', ctx.runId)}" (A) and "${spikeListName('s3', 'b', ctx.runId)}" (B), isPrivate: true (${lists});`,
    `  stop unless ${lists} sees A (otherwise the membership check above was incomplete).`,
    `Phase ${phase.name}: ${phase.toggles} sequential updateUserListsForItem(test repo), one every ${phase.intervalMs} ms, alternating`,
    '  [your existing lists + A] and [your existing lists + B], so every request adds the repo to a list.',
    '  Each toggle records sentAt, HTTP status, errors, x-ratelimit-* and retry-after. Stops at the first rate-limit error.',
    'Read only: the items of A and B (is the repo in the list of the last successful toggle only?); rateLimit again.',
    `Decisive only if a rate-limit error came, or at least ${DECISIVE_OK_IN_WINDOW} toggles SUCCEEDED inside one 60 s window and`,
    '  the read-back matches. Otherwise it prints "not decisive -> conservative 60/450".',
    'Ctrl+C stops after the current toggle and still runs finally; a second Ctrl+C exits and prints manual steps.',
    `finally: after a rate-limit error, wait for retry-after (at most ${MAX_WAIT_S} s); deleteUserList A and B; restore`,
    `  "not starred" (${star}) and re-read it. Each cleanup step is tried up to 3 times, 30 s and 60 s apart.`,
    `Mutations planned: at most ${mutationBudget(phase)} (2 creates, ${phase.toggles} toggles, 2 deletes, 1 star restore if needed);`,
    '  retries only if a cleanup step fails.',
    ...(phase.name === 'A'
      ? [`Phase A cannot reach ${DECISIVE_OK_IN_WINDOW} in 60 s, so it ends "not decisive" unless a rate limit hits.`,
          'Phase B is not planned (it needs --burst --confirm and explicit approval).']
      : []),
  ];
}

async function runToggles(b: Burst, ids: Readonly<Record<ToggleList, string>>, phase: Phase): Promise<readonly ToggleRecord[]> {
  const start = Date.now();
  const step = async (done: readonly ToggleRecord[]): Promise<readonly ToggleRecord[]> => {
    const index = done.length;
    const stop = done.some((record) => record.limited || record.status === 0);
    if (index >= phase.toggles || stop || b.abort.aborted()) return done;
    await sleep(Math.max(0, start + index * phase.intervalMs - Date.now()));
    const list: ToggleList = index % 2 === 0 ? 'A' : 'B';
    const sentAt = Date.now();
    const record = await setItemLists(b.lists, b.target.id, [...b.existing, ids[list]]).then(
      (res) => toRecord(index, list, sentAt, res, Date.now() - sentAt),
      (error: unknown) => thrownRecord(index, list, sentAt, messageOf(error), Date.now() - sentAt),
    );
    return step([...done, record]);
  };
  return step([]);
}

async function readRateLimit(client: Client): Promise<unknown> {
  const res = await client.graphql(RATE_LIMIT_QUERY);
  return res.ok ? dig(res.data, 'rateLimit') : { error: describeFailure(res) };
}

async function requireList(b: Burst, tag: string): Promise<string> {
  const made = await createList(b.lists, spikeListName('s3', tag, b.runId), 'zz-spike S3', b.created);
  if (made.id === null) throw new SpikeError(`createUserList failed: ${made.outcome.detail ?? ''}`);
  return made.id;
}

async function readBack(b: Burst, listA: string, listB: string, toggles: readonly ToggleRecord[]): Promise<boolean | null> {
  await sleep(SETTLE_MS);
  const has = (listId: string): Promise<boolean | null> => listHasItem(b.lists, listId, b.target.id).catch(() => null);
  return lastToggleHolds(toggles, await has(listA), await has(listB));
}

export async function runPhase(b: Burst, phase: Phase): Promise<void> {
  b.rec.set('rateLimitBefore', await readRateLimit(b.lists));
  b.abort.check('creating the spike lists');
  const listA = await requireList(b, 'a');
  await requireSeesList(b.lists, listA);
  const listB = await requireList(b, 'b');
  b.abort.check('the toggles');
  const startedAt = Date.now();
  const toggles = await runToggles(b, { A: listA, B: listB }, phase);
  b.rec.set('toggles', toggles);
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  const stateVerified = b.abort.aborted() ? null : await readBack(b, listA, listB, toggles);
  b.rec.set('summary', summarize(toggles, seconds, stateVerified));
  b.abort.check('the final rateLimit read');
  b.rec.set('rateLimitAfter', await readRateLimit(b.lists));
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
    out('  not decisive -> conservative 60/450');
    return;
  }
  out(`  toggles sent ${String(summary.sent)}, ok ${String(summary.ok)}, failed ${String(summary.failed)}, in ${String(summary.seconds)} s`);
  out(`  most successful toggles inside one 60 s window: ${String(summary.maxOkIn60s)}`);
  out(`  rate-limit error: ${yesNo(summary.rateLimitHit as boolean)}${summary.rateLimitHit === true ? ` at toggle ${String(summary.firstLimitedIndex)}` : ''}`);
  out(`  read-back: the repo is only in the list of the last successful toggle: ${yesNo(summary.stateVerified as boolean | null)}`);
  out(`  GraphQL points used during the toggles (x-ratelimit-used delta): ${String(summary.pointsUsedDelta ?? 'unknown')}`);
  out(`  ${String(summary.verdict)}`);
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const phase = phaseOf(ctx.args);
  const repo = readTestRepo();
  const lists = createClient(listsEnv(ctx.args), access);
  const star = createClient(starEnv(ctx.args), access);
  await requireSameAccount([lists, star], true);
  const target = await resolveRepo(star, repo);
  printStarBefore(target.viewerHasStarred);
  const existing = await requireCleanTestRepo(lists, target, 'S3', 2);
  const rec = createRecorder();
  const created = createIdSet();
  const abort = createAbortFlag(manualSteps(repo, target.viewerHasStarred));
  rec.set('phase', phase.name);
  rec.set('testRepoStarredBefore', target.viewerHasStarred);
  try {
    await runPhase({ lists, target, existing, created, abort, rec, runId: ctx.runId }, phase);
  } catch (error) {
    rec.set('aborted', messageOf(error));
  } finally {
    await waitIfLimited(rec.snapshot().summary);
    const cleanup = await deleteTrackedWithRetries([lists], created);
    const restored = await restoreStarConfirmed(star, target.id, target.viewerHasStarred);
    rec.set('cleanup', { listsRemaining: cleanup.remaining, starRestored: restored.restored, starDetail: restored.detail });
    printCleanup(repo, cleanup.remaining, restored, target.viewerHasStarred);
  }
  printSummary(phase, rec.snapshot().summary);
  return rec.snapshot();
}

// Runs as a script; offline tests import runPhase instead (main is false then).
if (import.meta.main !== false) {
  await runSpike({
    id: 's3-lists-secondary-limit',
    title: 'S3: do Lists mutations count against the content-creating secondary limit?',
    flags: { burst: { type: 'boolean' }, 'lists-token': { type: 'string' }, 'star-token': { type: 'string' } },
    flagHelp: [
      '--burst               Phase B: 85 toggles in under a minute. Executes only with --confirm, after explicit approval.',
      '--lists-token <NAME>  Token variable for Lists calls (default SPIKE_TOKEN_CLASSIC_USER; use what S1 found).',
      '--star-token <NAME>   Token variable for star calls (default SPIKE_TOKEN_FG_STARRING).',
    ],
    env: (args) => [listsEnv(args), starEnv(args), TEST_REPO_ENV],
    plan,
    execute,
  });
}
