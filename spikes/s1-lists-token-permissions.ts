// S1: which token, if any, can read and write GitHub Lists?
// Matrix of 3 tokens x 5 operations: read viewer.lists, createUserList,
// updateUserList, updateUserListsForItem, deleteUserList. "read" is ok only when the
// token sees a private fixture list made for the test: a token without Lists access
// can answer viewer.lists with no error but leave private lists out. The test repo is
// starred before the matrix, so add-to-list cannot fail just for being unstarred.
// Every test list is private and named zz-spike-*; finally deletes them and restores
// the original star state ("not starred", a precondition).

import type { Access, Client, IdSet, Recorder, TokenEnvName } from './lib/gh.ts';
import {
  createClient, createIdSet, createRecorder, formatTable, messageOf, out, readTestRepo, requireSameAccount, sequential,
  sleep, SpikeError, TEST_REPO_ENV, yesNo,
} from './lib/gh.ts';
import type { Outcome, RepoState } from './lib/lists.ts';
import {
  createList, deleteList, deleteTracked, failed, fetchLists, listHasItem, listsContaining, OK, outcomeOf, requireFreeSlots,
  requireOk, resolveRepo, seesList, setItemLists, setStar, SETTLE_MS, skipped, spikeListName, updateListDescription,
} from './lib/lists.ts';
import type { AbortFlag } from './lib/recovery.ts';
import {
  createAbortFlag, deleteTrackedWithRetries, manualSteps, printCleanup, printStarBefore, restoreStarConfirmed,
} from './lib/recovery.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

// The classic token goes first: if it can create lists, it makes the fixture lists.
const TOKENS: readonly { readonly env: TokenEnvName; readonly tag: string }[] = [
  { env: 'SPIKE_TOKEN_CLASSIC_USER', tag: 'classic' },
  { env: 'SPIKE_TOKEN_FG_ALL_ACCOUNT', tag: 'acct' },
  { env: 'SPIKE_TOKEN_FG_STARRING', tag: 'star' },
];
const STAR_TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_STARRING';
const OPERATIONS = ['read', 'create', 'update', 'addItem', 'delete'] as const;
// The read fixture, one pass list and one spare (LOW-11c); leftovers are also deleted after each pass.
const FREE_SLOTS = 3;

type Operation = (typeof OPERATIONS)[number];
export type Row = Readonly<Record<Operation, Outcome>>;
type WriteOps = Pick<Row, 'update' | 'addItem' | 'delete'>;
type OwnPass = { readonly create: Outcome; readonly ops: WriteOps | null };
export type Entry = { readonly env: TokenEnvName; readonly tag: string; readonly client: Client };
// Everything one run needs. Clients come in as values, so offline tests can pass fakes.
export type Run = {
  readonly runId: string;
  readonly entries: readonly Entry[];
  readonly star: Client;
  readonly target: RepoState;
  readonly created: IdSet;
  readonly abort: AbortFlag;
  readonly rec: Recorder;
  readonly settleMs: number;
};
type Base = Run & { readonly creator: Entry | null; readonly reader: Entry | null; readonly existing: readonly string[] | null };
type Fixture = { readonly id: string | null; readonly creator: Entry | null; readonly attempts: Readonly<Record<string, Outcome>> };

function plan(ctx: SpikeContext): readonly string[] {
  const repo = readTestRepo();
  const matrix = formatTable(['token', ...OPERATIONS], TOKENS.map((token) => [token.env, ...OPERATIONS.map(() => 'planned')]));
  return [
    'Read only: check that all tokens belong to one account (viewer ids are compared, never printed).',
    `Read only: resolve ${TEST_REPO_ENV}=${repo.fullName} (node id, viewerHasStarred) with ${STAR_TOKEN};`,
    '  print "Test repo star state before: starred / not starred".',
    'Read only, stop with "Nothing was changed" unless: the test repo is not starred; and, with the token that sees',
    `  the most lists, ${FREE_SLOTS} of the 32 list slots are free and the test repo is in none of your lists.`,
    `createUserList "${spikeListName('s1', 'read', ctx.runId)}" (isPrivate: true): the private fixture list, made by the`,
    `  first token that can (${TOKENS.map((token) => token.tag).join(', ')}).`,
    'Read, each token: viewer.lists. read = ok only if the token sees the private fixture list ("sees private list:',
    `  yes/no"); an answer without it is a FAIL, even with no error. One retry after ${(SETTLE_MS * 2) / 1000} s (Lists can lag).`,
    'Read only, with the first token that sees it: stop if the test repo is in any of your lists (only the fixture',
    '  list was made; cleanup deletes it). Then deleteUserList on the fixture list.',
    `addStar on the test repo (${STAR_TOKEN}), so add-to-list cannot fail just because the repo is unstarred.`,
    `Each token in turn, on its own list "${spikeListName('s1', '<tag>', ctx.runId)}": createUserList (isPrivate: true),`,
    '  updateUserList (description only, isPrivate: true), updateUserListsForItem (test repo: your existing lists',
    '  plus the spike list; ok only if a read-back finds the repo in the list), deleteUserList.',
    '  Leftover lists are deleted after each pass, so at most one spike list exists at a time.',
    'Each token whose create failed: the same three write operations on a list made by the fixture creator.',
    '  Without a token that sees private lists, updateUserListsForItem is skipped (it could drop a membership).',
    'Ctrl+C stops after the current request and still runs finally; a second Ctrl+C exits and prints manual steps.',
    'finally: delete every zz-spike list of this run; restore "not starred" and re-read it to confirm. Each step is',
    '  tried up to 3 times, 30 s and 60 s apart; if the star cannot be restored, a manual step is printed.',
    'Matrix to fill (token x operation):',
    ...matrix.map((line) => `  ${line}`),
    'Mutations: at most 21: up to 3 fixture creates, 1 fixture delete, 1 addStar, 3 creates, up to 3 creates of',
    '  lists for other tokens, 3 updates, 3 item updates, 3 deletes, 1 star restore; plus deletes of leftovers and',
    '  retries, only if needed.',
  ];
}

// ---------- read only, before any mutation ----------

async function mostListsEntry(entries: readonly Entry[]): Promise<Entry | null> {
  const counts = await sequential(entries, async (entry) => (await fetchLists(entry.client).catch(() => null))?.length ?? -1);
  const best = counts.reduce((top, count, index) => (count > (counts[top] ?? -1) ? index : top), 0);
  return (counts[best] ?? -1) >= 0 ? (entries[best] ?? null) : null;
}

// MEDIUM-4. A token that cannot see private lists may miss some, so the membership
// check runs again later with a token proven to see them.
export async function preconditions(entries: readonly Entry[], target: RepoState): Promise<void> {
  if (target.viewerHasStarred) {
    throw new SpikeError(`${TEST_REPO_ENV} is already starred. S1 needs a repo you have not starred. Nothing was changed.`);
  }
  const best = await mostListsEntry(entries);
  if (best === null) {
    out('Note: no token could read your lists; they are checked again once the private fixture list exists.');
    return;
  }
  await requireFreeSlots(best.client, FREE_SLOTS);
  if ((await listsContaining(best.client, target.id)).length > 0) {
    throw new SpikeError(`${TEST_REPO_ENV} is already in one of your lists. Pick another repo. Nothing was changed.`);
  }
}

// ---------- fixture list and reads (HIGH-1) ----------

async function createFixture(run: Run): Promise<Fixture> {
  const name = spikeListName('s1', 'read', run.runId);
  const tryNext = async (previous: Promise<Fixture>, entry: Entry): Promise<Fixture> => {
    const done = await previous;
    if (done.id !== null) return done;
    run.abort.check('creating the private fixture list');
    const made = await createList(entry.client, name, 'zz-spike S1 read fixture', run.created);
    return { id: made.id, creator: made.id === null ? null : entry, attempts: { ...done.attempts, [entry.env]: made.outcome } };
  };
  return run.entries.reduce(tryNext, Promise.resolve<Fixture>({ id: null, creator: null, attempts: {} }));
}

async function readPass(run: Run, fixtureId: string | null): Promise<readonly Outcome[]> {
  if (fixtureId === null) {
    return run.entries.map(() => skipped('no token could make the private fixture list, so private-list visibility was not tested'));
  }
  await sleep(run.settleMs);
  return sequential(run.entries, async (entry) => {
    run.abort.check(`reading lists with ${entry.env}`);
    return seesList(entry.client, fixtureId, run.settleMs * 2);
  });
}

const seesPrivate = (read: Outcome | undefined): boolean | null =>
  read === undefined || read.status === 'skipped' ? null : read.status === 'ok';

// With a token proven to see private lists: stop if the repo is in any of your lists.
async function confirmMemberships(run: Run, reads: readonly Outcome[]): Promise<Pick<Base, 'reader' | 'existing'>> {
  const reader = run.entries.find((_, index) => reads[index]?.status === 'ok') ?? null;
  if (reader === null) return { reader, existing: null };
  run.abort.check('checking your lists');
  const existing = await listsContaining(reader.client, run.target.id);
  if (existing.length > 0) {
    throw new SpikeError(
      `${TEST_REPO_ENV} is in one of your private lists. Stopping before any change to it; only the zz-spike ` +
        'fixture list was made, and cleanup deletes it.',
    );
  }
  return { reader, existing };
}

// MEDIUM-5: star first, so an add-to-list failure is about the token, not the star state.
async function starForTest(run: Run): Promise<void> {
  run.abort.check('starring the test repo');
  requireOk(await setStar(run.star, run.target.id, true), `addStar with ${STAR_TOKEN} before the matrix`);
  run.rec.set('starredForTheMatrix', true);
}

// ---------- the matrix ----------

// LOW-11c: deletes this run's leftover lists, the fixture creator first.
async function sweep(base: Base): Promise<void> {
  const first = base.creator === null ? [] : [base.creator];
  const order = [...first, ...base.entries.filter((entry) => entry !== base.creator)];
  await deleteTracked(order.map((entry) => entry.client), base.created);
}

// The membership is read back with the reader instead of trusting res.ok.
async function addItem(base: Base, entry: Entry, listId: string): Promise<Outcome> {
  if (base.reader === null || base.existing === null) {
    return skipped('no token sees your private lists, so an existing membership could be lost; not sent');
  }
  const res = await setItemLists(entry.client, base.target.id, [...base.existing, listId]);
  if (!res.ok) return outcomeOf(res);
  await sleep(base.settleMs);
  const present = await listHasItem(base.reader.client, listId, base.target.id).catch((error: unknown) => messageOf(error));
  if (present === true) return OK;
  return failed(present === false
    ? 'answered ok, but a read-back does not find the repo in the list'
    : `answered ok, but the read-back failed: ${present}`);
}

async function writeOps(base: Base, entry: Entry, listId: string): Promise<WriteOps> {
  base.abort.check(`the write operations of ${entry.env}`);
  const update = await updateListDescription(entry.client, listId, 'zz-spike S1 updated');
  const added = await addItem(base, entry, listId);
  const removed = await deleteList(entry.client, listId, base.created);
  return { update, addItem: added, delete: removed };
}

async function ownPass(base: Base, entry: Entry): Promise<OwnPass> {
  base.abort.check(`createUserList with ${entry.env}`);
  const own = await createList(entry.client, spikeListName('s1', entry.tag, base.runId), 'zz-spike S1', base.created);
  const ops = own.id === null ? null : await writeOps(base, entry, own.id);
  await sweep(base);
  return { create: own.outcome, ops };
}

async function fixturePass(base: Base, entry: Entry): Promise<WriteOps> {
  const none = (reason: string): WriteOps => ({ update: skipped(reason), addItem: skipped(reason), delete: skipped(reason) });
  if (base.creator === null) return none('no list: no token could create one');
  base.abort.check(`a list for ${entry.env}`);
  const name = spikeListName('s1', 'fx', entry.tag, base.runId);
  const made = await createList(base.creator.client, name, 'zz-spike S1 fixture', base.created);
  const ops = made.id === null ? none(`fixture create failed: ${made.outcome.detail ?? ''}`) : await writeOps(base, entry, made.id);
  await sweep(base);
  return ops;
}

// Everything after the read-only preconditions. Rows follow run.entries.
export async function runMatrix(run: Run): Promise<readonly Row[]> {
  const fixture = await createFixture(run);
  run.rec.set('fixture', { createdBy: fixture.creator?.env ?? null, attempts: fixture.attempts });
  const reads = await readPass(run, fixture.id);
  run.rec.set('seesPrivateList', Object.fromEntries(run.entries.map((entry, index) => [entry.env, seesPrivate(reads[index])])));
  const base: Base = { ...run, creator: fixture.creator, ...(await confirmMemberships(run, reads)) };
  await sweep(base);
  await starForTest(run);
  const own = await sequential(run.entries, (entry) => ownPass(base, entry));
  // If no token made the read fixture (for example a transient error), the first own create that worked makes the lists.
  const ownCreator = run.entries.find((_, index) => own[index]?.create.status === 'ok') ?? null;
  const fxBase: Base = { ...base, creator: base.creator ?? ownCreator };
  const ops = await sequential(run.entries, async (entry, index) => own[index]?.ops ?? fixturePass(fxBase, entry));
  const missing = skipped('not run');
  return run.entries.map((_, index) => ({
    read: reads[index] ?? missing,
    create: own[index]?.create ?? missing,
    update: ops[index]?.update ?? missing,
    addItem: ops[index]?.addItem ?? missing,
    delete: ops[index]?.delete ?? missing,
  }));
}

const cell = (outcome: Outcome): string => ({ ok: 'ok', failed: 'FAIL', skipped: 'skip' })[outcome.status];

function printMatrix(entries: readonly Entry[], rows: readonly Row[]): void {
  out('S1 results (ok / FAIL / skip):');
  const table = formatTable(['token', ...OPERATIONS], entries.map((entry, index) => {
    const row = rows[index];
    return [entry.env, ...OPERATIONS.map((op) => (row === undefined ? '?' : cell(row[op])))];
  }));
  table.forEach((line) => out(`  ${line}`));
  out(`  sees private list (read): ${entries.map((entry, index) => `${entry.env} ${yesNo(seesPrivate(rows[index]?.read))}`).join(', ')}`);
  const details = entries.flatMap((entry, index) =>
    OPERATIONS.flatMap((op) => {
      const outcome = rows[index]?.[op];
      return outcome === undefined || outcome.status === 'ok' ? [] : [`  ${entry.env} ${op}: ${outcome.detail ?? ''}`];
    }),
  );
  if (details.length > 0) out('Details:');
  details.forEach((line) => out(line));
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const repo = readTestRepo();
  const star = createClient(STAR_TOKEN, access);
  const entries: readonly Entry[] = TOKENS.map((token) => ({ ...token, client: createClient(token.env, access) }));
  await requireSameAccount(entries.map((entry) => entry.client), true);
  const target = await resolveRepo(star, repo);
  printStarBefore(target.viewerHasStarred);
  await preconditions(entries, target);
  const rec = createRecorder();
  const created = createIdSet();
  const abort = createAbortFlag(manualSteps(repo, target.viewerHasStarred));
  rec.set('testRepoStarredBefore', target.viewerHasStarred);
  try {
    const rows = await runMatrix({ runId: ctx.runId, entries, star, target, created, abort, rec, settleMs: SETTLE_MS });
    rec.set('matrix', Object.fromEntries(entries.map((entry, index) => [entry.env, rows[index]])));
    printMatrix(entries, rows);
  } catch (error) {
    rec.set('aborted', messageOf(error));
  } finally {
    const lists = await deleteTrackedWithRetries(entries.map((entry) => entry.client), created);
    const restored = await restoreStarConfirmed(star, target.id, target.viewerHasStarred);
    rec.set('cleanup', { listsRemaining: lists.remaining, starRestored: restored.restored, starDetail: restored.detail });
    printCleanup(repo, lists.remaining, restored, target.viewerHasStarred);
  }
  return rec.snapshot();
}

// Runs as a script; offline tests import runMatrix and preconditions instead (main is false then).
if (import.meta.main !== false) {
  await runSpike({
    id: 's1-lists-token-permissions',
    title: 'S1: which token can read and write GitHub Lists (3 tokens x 5 operations)',
    env: () => [...TOKENS.map((token) => token.env), TEST_REPO_ENV],
    plan,
    execute,
  });
}
