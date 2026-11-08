// S2: does updateUserListsForItem star the repo? Is listIds replace-all? Does
// unstar remove the repo from lists? Does re-starring reset starred_at (A9, A10)?
// Preconditions keep it safe: the test repo must be unstarred and in none of your
// lists, checked with a lists token that is then shown to see private lists, so
// sending [B] alone (no union, on purpose) cannot touch your own lists.
// finally deletes both test lists and restores the original star state.

import type { Access, CliArgs, Client, IdSet, Recorder } from './lib/gh.ts';
import {
  createClient, createIdSet, createRecorder, describeFailure, messageOf, out, readTestRepo, requireSameAccount, sleep,
  SpikeError, TEST_REPO_ENV, tokenFlag, yesNo,
} from './lib/gh.ts';
import type { Membership, RepoState } from './lib/lists.ts';
import {
  createList, isStarred, latestStarredAt, listHasItem, listIdsReplaceAll, requireCleanTestRepo, requireOk,
  requireSeesList, resolveRepo, setItemLists, setStar, SETTLE_MS, spikeListName,
} from './lib/lists.ts';
import type { AbortFlag } from './lib/recovery.ts';
import {
  createAbortFlag, deleteTrackedWithRetries, manualSteps, printCleanup, printStarBefore, restoreStarConfirmed,
} from './lib/recovery.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const RESTAR_GAP_MS = 2500;
const listsEnv = (args: CliArgs) => tokenFlag(args, 'lists-token', 'SPIKE_TOKEN_CLASSIC_USER');
const starEnv = (args: CliArgs) => tokenFlag(args, 'star-token', 'SPIKE_TOKEN_FG_STARRING');

type Env = {
  readonly lists: Client;
  readonly star: Client;
  readonly target: RepoState;
  readonly created: IdSet;
  readonly runId: string;
  readonly rec: Recorder;
  readonly abort: AbortFlag;
};

function plan(ctx: SpikeContext): readonly string[] {
  const lists = listsEnv(ctx.args);
  const star = starEnv(ctx.args);
  return [
    'Read only: check that both tokens belong to one account (viewer ids are compared, never printed).',
    `Read only: resolve ${TEST_REPO_ENV}=${readTestRepo().fullName} with ${star}; print "Test repo star state before: ...".`,
    '  Stop if you have already starred it ("Nothing was changed").',
    `Read only: enumerate your lists and their items with ${lists}. Stop if the test repo is in any of them,`,
    '  or if fewer than 2 of the 32 list slots are free ("Nothing was changed").',
    `createUserList "${spikeListName('s2', 'a', ctx.runId)}" (A), isPrivate: true (${lists}); stop unless ${lists} sees A`,
    `  (otherwise the membership check above was incomplete). Then "${spikeListName('s2', 'b', ctx.runId)}" (B), isPrivate: true.`,
    'updateUserListsForItem(test repo, [A]); then read viewerHasStarred: does adding to a list star it?',
    `  If it fails for the unstarred repo, record that, star the repo (${star}) and retry.`,
    'Read the items of A.',
    'updateUserListsForItem(test repo, [B]) with B alone (no union, on purpose): is listIds replace-all?',
    '  Read the items of A and B. Replace-all is answered only if the repo was in A before and is in B now.',
    `Star the repo if it is not starred (${star}); read starred_at; removeStar; read the items of A and B:`,
    '  does unstar remove the repo from lists? (A10)',
    `Wait ${RESTAR_GAP_MS / 1000} s; addStar again; read starred_at: does re-starring reset it? (A9)`,
    'Ctrl+C stops after the current step and still runs finally; a second Ctrl+C exits and prints manual steps.',
    `finally: deleteUserList A and B (${lists}); restore the original star state, "not starred" (${star}), and re-read`,
    '  it. Each cleanup step is tried up to 3 times, 30 s and 60 s apart; then a manual step is printed.',
    'Mutations: 2 creates, 2 or 3 item updates, up to 4 star changes, 2 deletes, and 1 star restore if needed.',
  ];
}

async function requireList(env: Env, tag: string): Promise<string> {
  env.abort.check(`createUserList ${tag.toUpperCase()}`);
  const made = await createList(env.lists, spikeListName('s2', tag, env.runId), 'zz-spike S2', env.created);
  if (made.id === null) throw new SpikeError(`createUserList failed: ${made.outcome.detail ?? ''}`);
  return made.id;
}

async function addToA(env: Env, listA: string): Promise<void> {
  env.abort.check('adding the repo to A');
  const first = await setItemLists(env.lists, env.target.id, [listA]);
  env.rec.set('addToUnstarredRepoOk', first.ok);
  env.rec.set('addToUnstarredRepoError', first.ok ? null : describeFailure(first));
  await sleep(SETTLE_MS);
  env.rec.set('addStarsRepo', first.ok ? await isStarred(env.star, env.target.id) : null);
  if (first.ok) return;
  requireOk(await setStar(env.star, env.target.id, true), 'addStar before the retry');
  requireOk(await setItemLists(env.lists, env.target.id, [listA]), 'updateUserListsForItem retry on a starred repo');
}

async function membership(env: Env, listA: string, listB: string): Promise<Membership> {
  await sleep(SETTLE_MS);
  return { inA: await listHasItem(env.lists, listA, env.target.id), inB: await listHasItem(env.lists, listB, env.target.id) };
}

async function starChecks(env: Env, listA: string, listB: string, wasInList: boolean): Promise<void> {
  env.abort.check('the star checks');
  if (!(await isStarred(env.star, env.target.id))) requireOk(await setStar(env.star, env.target.id, true), 'addStar');
  await sleep(SETTLE_MS);
  const firstStarredAt = await latestStarredAt(env.star, env.target.id);
  requireOk(await setStar(env.star, env.target.id, false), 'removeStar');
  const afterUnstar = await membership(env, listA, listB);
  env.rec.set('afterUnstar', afterUnstar);
  env.rec.set('unstarRemovesFromLists', wasInList ? !(afterUnstar.inA || afterUnstar.inB) : null);
  env.abort.check('the re-star check');
  await sleep(RESTAR_GAP_MS);
  requireOk(await setStar(env.star, env.target.id, true), 'addStar again');
  await sleep(SETTLE_MS);
  const secondStarredAt = await latestStarredAt(env.star, env.target.id);
  const comparable = firstStarredAt !== null && secondStarredAt !== null;
  env.rec.set('restarResetsStarredAt', comparable ? firstStarredAt !== secondStarredAt : null);
}

async function runSteps(env: Env): Promise<void> {
  const listA = await requireList(env, 'a');
  await requireSeesList(env.lists, listA);
  const listB = await requireList(env, 'b');
  await addToA(env, listA);
  const inAAfterAdd = (await membership(env, listA, listB)).inA;
  env.rec.set('inAAfterAdd', inAAfterAdd);
  env.abort.check('sending [B] alone');
  requireOk(await setItemLists(env.lists, env.target.id, [listB]), 'updateUserListsForItem with [B]');
  const afterB = await membership(env, listA, listB);
  env.rec.set('afterSendingOnlyB', afterB);
  env.rec.set('listIdsReplaceAll', listIdsReplaceAll(inAAfterAdd, afterB));
  await starChecks(env, listA, listB, afterB.inA || afterB.inB);
}

function printFindings(result: Readonly<Record<string, unknown>>): void {
  const flag = (key: string): string => yesNo(result[key] as boolean | null | undefined);
  out('S2 results:');
  out(`  updateUserListsForItem works on an unstarred repo: ${flag('addToUnstarredRepoOk')}`);
  out(`  adding to a list stars the repo: ${flag('addStarsRepo')}`);
  out(`  listIds is replace-all: ${flag('listIdsReplaceAll')}`);
  out(`  unstar removes the repo from lists (A10): ${flag('unstarRemovesFromLists')}`);
  out(`  re-starring resets starred_at (A9): ${flag('restarResetsStarredAt')}`);
  if (typeof result.addToUnstarredRepoError === 'string') out(`  add error: ${result.addToUnstarredRepoError}`);
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const repo = readTestRepo();
  const lists = createClient(listsEnv(ctx.args), access);
  const star = createClient(starEnv(ctx.args), access);
  await requireSameAccount([lists, star], true);
  const target = await resolveRepo(star, repo);
  printStarBefore(target.viewerHasStarred);
  await requireCleanTestRepo(lists, target, 'S2', 2);
  const abort = createAbortFlag(manualSteps(repo, target.viewerHasStarred));
  const env: Env = { lists, star, target, created: createIdSet(), runId: ctx.runId, rec: createRecorder(), abort };
  env.rec.set('testRepoStarredBefore', target.viewerHasStarred);
  try {
    await runSteps(env);
  } catch (error) {
    env.rec.set('aborted', messageOf(error));
  } finally {
    const cleanup = await deleteTrackedWithRetries([lists], env.created);
    const restored = await restoreStarConfirmed(star, target.id, target.viewerHasStarred);
    env.rec.set('cleanup', { listsRemaining: cleanup.remaining, starRestored: restored.restored, starDetail: restored.detail });
    printCleanup(repo, cleanup.remaining, restored, target.viewerHasStarred);
  }
  printFindings(env.rec.snapshot());
  return env.rec.snapshot();
}

await runSpike({
  id: 's2-lists-autostar-replace-all',
  title: 'S2: does adding to a list star the repo, is listIds replace-all, does unstar remove from lists',
  flags: { 'lists-token': { type: 'string' }, 'star-token': { type: 'string' } },
  flagHelp: [
    '--lists-token <NAME>  Token variable for Lists calls (default SPIKE_TOKEN_CLASSIC_USER; use what S1 found).',
    '--star-token <NAME>   Token variable for star calls (default SPIKE_TOKEN_FG_STARRING).',
  ],
  env: (args) => [listsEnv(args), starEnv(args), TEST_REPO_ENV],
  plan,
  execute,
});
