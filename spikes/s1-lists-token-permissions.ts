// S1: which token, if any, can read and write GitHub Lists?
// Matrix of 3 tokens x 5 operations: read viewer.lists, createUserList,
// updateUserList, updateUserListsForItem, deleteUserList. Every test list is
// private and named zz-spike-*; finally deletes them and restores the star state.

import type { Access, Client, IdSet, TokenEnvName } from './lib/gh.ts';
import { createClient, createIdSet, createRecorder, formatTable, messageOf, out, readTestRepo, sequential, TEST_REPO_ENV } from './lib/gh.ts';
import type { Outcome, RepoState, StarRestore } from './lib/lists.ts';
import {
  CLEANUP_HINT, createList, deleteList, deleteTracked, listsContaining, outcomeOf, readListsOutcome,
  requireFreeSlots, resolveRepo, restoreStar, setItemLists, skipped, spikeListName, updateListDescription,
} from './lib/lists.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

// The classic token goes first: if it can create lists, it creates fixture lists for the others.
const TOKENS: readonly { readonly env: TokenEnvName; readonly tag: string }[] = [
  { env: 'SPIKE_TOKEN_CLASSIC_USER', tag: 'classic' },
  { env: 'SPIKE_TOKEN_FG_ALL_ACCOUNT', tag: 'acct' },
  { env: 'SPIKE_TOKEN_FG_STARRING', tag: 'star' },
];
const STAR_TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_STARRING';
const OPERATIONS = ['read', 'create', 'update', 'addItem', 'delete'] as const;
type Operation = (typeof OPERATIONS)[number];
type Row = Readonly<Record<Operation, Outcome>>;
type WriteOps = Pick<Row, 'update' | 'addItem' | 'delete'>;
type Entry = { readonly env: TokenEnvName; readonly tag: string; readonly client: Client };
type Base = {
  readonly runId: string;
  readonly target: RepoState;
  readonly existing: readonly string[] | null;
  readonly created: IdSet;
};
type OwnPass = { readonly create: Outcome; readonly ops: WriteOps | null };

function plan(ctx: SpikeContext): readonly string[] {
  const repo = readTestRepo();
  const matrix = formatTable(['token', ...OPERATIONS], TOKENS.map((token) => [token.env, ...OPERATIONS.map(() => 'planned')]));
  return [
    `Read only: resolve ${TEST_REPO_ENV}=${repo.fullName} (node id, viewerHasStarred) with ${STAR_TOKEN}.`,
    'Read only, each token: query viewer.lists.',
    'Read only, with the first token that can read lists: check that 1 of the 32 list slots is free, and find',
    '  which of your own lists already contain the test repo. Those list ids are kept in every listIds sent',
    '  (union), so no existing membership is removed.',
    `Each token in turn, on its own list "${spikeListName('s1', '<tag>', ctx.runId)}": createUserList (isPrivate: true),`,
    '  updateUserList (description only, isPrivate: true), updateUserListsForItem (test repo: your existing lists',
    '  plus the spike list), deleteUserList. At most one spike list exists at a time.',
    'Each token whose create failed: the same three write operations on a fixture list created by a token that could.',
    '  If your lists cannot be read, updateUserListsForItem is skipped (it could drop an existing membership).',
    `finally: delete every zz-spike list of this run that still exists; restore the star state with ${STAR_TOKEN}.`,
    'Matrix to fill (token x operation):',
    ...matrix.map((line) => `  ${line}`),
    'Mutations: at most 15 list mutations (3 creates, up to 3 fixture creates, 3 updates, 3 item updates,',
    '  3 deletes), plus cleanup deletes and at most 1 star restore, only if needed.',
  ];
}

async function writeOps(base: Base, entry: Entry, listId: string): Promise<WriteOps> {
  const update = await updateListDescription(entry.client, listId, 'zz-spike S1 updated');
  const addItem =
    base.existing === null
      ? skipped('your lists could not be read, so membership could be lost; not sent')
      : outcomeOf(await setItemLists(entry.client, base.target.id, [...base.existing, listId]));
  const removed = await deleteList(entry.client, listId, base.created);
  return { update, addItem, delete: removed };
}

async function ownPass(base: Base, entry: Entry): Promise<OwnPass> {
  const own = await createList(entry.client, spikeListName('s1', entry.tag, base.runId), 'zz-spike S1', base.created);
  return { create: own.outcome, ops: own.id === null ? null : await writeOps(base, entry, own.id) };
}

async function fixturePass(base: Base, creator: Entry | null, entry: Entry): Promise<WriteOps> {
  const none = (reason: string): WriteOps => ({ update: skipped(reason), addItem: skipped(reason), delete: skipped(reason) });
  if (creator === null) return none('no list: no token could create one');
  const name = spikeListName('s1', 'fx', entry.tag, base.runId);
  const made = await createList(creator.client, name, 'zz-spike S1 fixture', base.created);
  return made.id === null ? none(`fixture create failed: ${made.outcome.detail ?? ''}`) : writeOps(base, entry, made.id);
}

async function runMatrix(runId: string, entries: readonly Entry[], target: RepoState, created: IdSet): Promise<readonly Row[]> {
  const reads = await sequential(entries, (entry) => readListsOutcome(entry.client));
  const reader = entries.find((_, index) => reads[index]?.status === 'ok');
  if (reader !== undefined) await requireFreeSlots(reader.client, 1);
  const existing = reader === undefined ? null : await listsContaining(reader.client, target.id);
  const base: Base = { runId, target, existing, created };
  const own = await sequential(entries, (entry) => ownPass(base, entry));
  const creator = entries.find((_, index) => own[index]?.create.status === 'ok') ?? null;
  const ops = await sequential(entries, async (entry, index) => own[index]?.ops ?? fixturePass(base, creator, entry));
  const missing = skipped('not run');
  return entries.map((_, index) => ({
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
  const details = entries.flatMap((entry, index) =>
    OPERATIONS.flatMap((op) => {
      const outcome = rows[index]?.[op];
      return outcome === undefined || outcome.status === 'ok' ? [] : [`  ${entry.env} ${op}: ${outcome.detail ?? ''}`];
    }),
  );
  if (details.length > 0) out('Details:');
  details.forEach((line) => out(line));
}

function printCleanup(remaining: number, star: StarRestore): void {
  out(`Cleanup: zz-spike lists left from this run: ${remaining}; star state restored: ${star.restored ? 'yes' : 'NO'}`);
  if (star.detail !== null) out(`  star restore: ${star.detail}`);
  if (remaining > 0 || !star.restored) out(`  ${CLEANUP_HINT}`);
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const starClient = createClient(STAR_TOKEN, access);
  const entries: readonly Entry[] = TOKENS.map((token) => ({ ...token, client: createClient(token.env, access) }));
  const target = await resolveRepo(starClient, readTestRepo());
  const rec = createRecorder();
  const created = createIdSet();
  rec.set('testRepoStarredBefore', target.viewerHasStarred);
  try {
    const rows = await runMatrix(ctx.runId, entries, target, created);
    rec.set('matrix', Object.fromEntries(entries.map((entry, index) => [entry.env, rows[index]])));
    printMatrix(entries, rows);
  } catch (error) {
    rec.set('aborted', messageOf(error));
  } finally {
    const lists = await deleteTracked(entries.map((entry) => entry.client), created);
    const star = await restoreStar(starClient, target.id, target.viewerHasStarred);
    rec.set('cleanup', { listsRemaining: lists.remaining, starRestored: star.restored, starDetail: star.detail });
    printCleanup(lists.remaining, star);
  }
  return rec.snapshot();
}

await runSpike({
  id: 's1-lists-token-permissions',
  title: 'S1: which token can read and write GitHub Lists (3 tokens x 5 operations)',
  env: () => [...TOKENS.map((token) => token.env), TEST_REPO_ENV],
  plan,
  execute,
});
