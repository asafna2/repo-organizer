// GraphQL helpers for GitHub Lists and stars, shared by S1, S2, S3 and cleanup.
// Test lists are always created with isPrivate: true and a "zz-spike-" name,
// and every created list id is tracked so a finally block can delete it.

import type { Client, GqlResult, IdSet, RepoRef } from './gh.ts';
import { describeFailure, dig, messageOf, sequential, sleep, SpikeError, TEST_REPO_ENV } from './gh.ts';

export const LIST_PREFIX = 'zz-spike-';
const MAX_LIST_NAME = 32;
export const MAX_LISTS = 32;
const MAX_LISTS_READ = 500;
const MAX_ITEMS_READ = 20_000;
// Pause before reading back a Lists change (reads can lag right after a mutation).
export const SETTLE_MS = 1500;
export const CLEANUP_HINT = 'Run: node --env-file=.env spikes/cleanup.ts --preview, then --confirm.';

export type Outcome = { readonly status: 'ok' | 'failed' | 'skipped'; readonly detail: string | null };
export const OK: Outcome = { status: 'ok', detail: null };
export const skipped = (reason: string): Outcome => ({ status: 'skipped', detail: reason });
export const failed = (detail: string): Outcome => ({ status: 'failed', detail });
export const outcomeOf = (res: GqlResult): Outcome => (res.ok ? OK : failed(describeFailure(res)));

export function requireOk(res: GqlResult, what: string): void {
  if (!res.ok) {
    throw new SpikeError(`${what} failed: ${describeFailure(res)}`);
  }
}

export function spikeListName(...parts: readonly string[]): string {
  const name = `${LIST_PREFIX}${parts.join('-')}`;
  if (name.length > MAX_LIST_NAME) {
    throw new SpikeError(`List name longer than ${MAX_LIST_NAME} characters: ${name}`);
  }
  return name;
}

// ---------- repository and stars ----------

export type RepoState = { readonly id: string; readonly viewerHasStarred: boolean };

const REPO_QUERY = 'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id viewerHasStarred } }';
const STAR_STATE = 'query($id: ID!) { node(id: $id) { ... on Repository { viewerHasStarred } } }';
const ADD_STAR = 'mutation($id: ID!) { addStar(input: { starrableId: $id }) { starrable { viewerHasStarred } } }';
const REMOVE_STAR = 'mutation($id: ID!) { removeStar(input: { starrableId: $id }) { starrable { viewerHasStarred } } }';
const LATEST_STAR =
  'query { viewer { starredRepositories(first: 1, orderBy: { field: STARRED_AT, direction: DESC }) { edges { starredAt node { id } } } } }';

export async function resolveRepo(client: Client, repo: RepoRef): Promise<RepoState> {
  const res = await client.graphql(REPO_QUERY, { owner: repo.owner, name: repo.name });
  const id = dig(res.data, 'repository', 'id');
  const starred = dig(res.data, 'repository', 'viewerHasStarred');
  if (!res.ok || typeof id !== 'string' || typeof starred !== 'boolean') {
    throw new SpikeError(`Could not read ${repo.fullName} with ${client.envName}: ${describeFailure(res)}`);
  }
  return { id, viewerHasStarred: starred };
}

export async function isStarred(client: Client, repoId: string): Promise<boolean> {
  const res = await client.graphql(STAR_STATE, { id: repoId });
  const value = dig(res.data, 'node', 'viewerHasStarred');
  if (!res.ok || typeof value !== 'boolean') {
    throw new SpikeError(`Could not read the star state with ${client.envName}: ${describeFailure(res)}`);
  }
  return value;
}

export function setStar(client: Client, repoId: string, starred: boolean): Promise<GqlResult> {
  return client.graphql(starred ? ADD_STAR : REMOVE_STAR, { id: repoId });
}

// starred_at of the test repo, read as the most recent star (it was starred moments ago).
export async function latestStarredAt(client: Client, repoId: string): Promise<string | null> {
  const res = await client.graphql(LATEST_STAR);
  const edge = dig(res.data, 'viewer', 'starredRepositories', 'edges', 0);
  const starredAt = dig(edge, 'starredAt');
  return dig(edge, 'node', 'id') === repoId && typeof starredAt === 'string' ? starredAt : null;
}

export type StarRestore = { readonly restored: boolean; readonly changed: boolean; readonly detail: string | null };

// finally-step: puts the star state back to what it was before the spike.
export async function restoreStar(client: Client, repoId: string, wanted: boolean): Promise<StarRestore> {
  try {
    if ((await isStarred(client, repoId)) === wanted) {
      return { restored: true, changed: false, detail: null };
    }
    const res = await setStar(client, repoId, wanted);
    return { restored: res.ok, changed: res.ok, detail: res.ok ? null : describeFailure(res) };
  } catch (error) {
    return { restored: false, changed: false, detail: messageOf(error) };
  }
}

// ---------- reading lists ----------

export type ListInfo = { readonly id: string; readonly name: string };

const CAN_READ_LISTS = 'query { viewer { lists(first: 1) { totalCount } } }';
const LISTS_PAGE =
  'query($after: String) { viewer { lists(first: 100, after: $after) { nodes { id name } pageInfo { hasNextPage endCursor } } } }';
const ITEMS_PAGE =
  'query($id: ID!, $after: String) { node(id: $id) { ... on UserList { items(first: 100, after: $after) { nodes { ... on Repository { id } } pageInfo { hasNextPage endCursor } } } } }';

export async function readListsOutcome(client: Client): Promise<Outcome> {
  const res = await client.graphql(CAN_READ_LISTS);
  return res.ok && typeof dig(res.data, 'viewer', 'lists', 'totalCount') === 'number' ? OK : failed(describeFailure(res));
}

function nextCursor(connection: unknown): string | null {
  const cursor = dig(connection, 'pageInfo', 'endCursor');
  return dig(connection, 'pageInfo', 'hasNextPage') === true && typeof cursor === 'string' ? cursor : null;
}

function toListInfos(nodes: unknown): readonly ListInfo[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.flatMap((node: unknown) => {
    const id = dig(node, 'id');
    const name = dig(node, 'name');
    return typeof id === 'string' && typeof name === 'string' ? [{ id, name }] : [];
  });
}

// A partial answer would make "the repo is in none of your lists" look true, so a
// read that hits its cap throws instead of returning what it has.
function capHit(what: string, cap: number): SpikeError {
  return new SpikeError(`Stopped reading ${what} at ${cap} entries; a partial result is not used. Nothing was changed by this read.`);
}

export async function fetchLists(client: Client, after: string | null = null, done: readonly ListInfo[] = []): Promise<readonly ListInfo[]> {
  const res = await client.graphql(LISTS_PAGE, { after });
  const connection = dig(res.data, 'viewer', 'lists');
  if (!res.ok || typeof connection !== 'object' || connection === null) {
    throw new SpikeError(`Could not read your lists with ${client.envName}: ${describeFailure(res)}`);
  }
  const all = [...done, ...toListInfos(dig(connection, 'nodes'))];
  const next = nextCursor(connection);
  if (next === null) return all;
  if (all.length >= MAX_LISTS_READ) throw capHit('your lists', MAX_LISTS_READ);
  return fetchLists(client, next, all);
}

export async function listItemIds(client: Client, listId: string, after: string | null = null, done: readonly string[] = []): Promise<readonly string[]> {
  const res = await client.graphql(ITEMS_PAGE, { id: listId, after });
  const connection = dig(res.data, 'node', 'items');
  if (!res.ok || typeof connection !== 'object' || connection === null) {
    throw new SpikeError(`Could not read list items with ${client.envName}: ${describeFailure(res)}`);
  }
  const nodes = dig(connection, 'nodes');
  const ids = Array.isArray(nodes) ? nodes.map((node: unknown) => dig(node, 'id')).filter((id): id is string => typeof id === 'string') : [];
  const all = [...done, ...ids];
  const next = nextCursor(connection);
  if (next === null) return all;
  if (all.length >= MAX_ITEMS_READ) throw capHit('the items of a list', MAX_ITEMS_READ);
  return listItemIds(client, listId, next, all);
}

export async function listHasItem(client: Client, listId: string, itemId: string): Promise<boolean> {
  return (await listItemIds(client, listId)).includes(itemId);
}

const NOT_VISIBLE = 'the lists query answered, but without the private test list (sees private list: no)';

async function looksFor(client: Client, listId: string): Promise<boolean | string> {
  try {
    return (await fetchLists(client)).some((list) => list.id === listId);
  } catch (error) {
    return messageOf(error);
  }
}

// HIGH-1: a token without Lists access can answer viewer.lists with no error but
// leave out private lists, so a token "can read lists" only when it sees a private
// list created for the test. One retry after retryMs, as Lists can lag after a create.
export async function seesList(client: Client, listId: string, retryMs: number = SETTLE_MS * 2): Promise<Outcome> {
  const first = await looksFor(client, listId);
  if (first === true) return OK;
  if (typeof first === 'string') return failed(first);
  await sleep(retryMs);
  const second = await looksFor(client, listId);
  if (second === true) return OK;
  return failed(typeof second === 'string' ? second : NOT_VISIBLE);
}

// S2 and S3: the membership precondition is only complete when the lists token sees
// private lists, so it must see the private test list just created; otherwise stop.
export async function requireSeesList(client: Client, listId: string, retryMs?: number): Promise<void> {
  const seen = await seesList(client, listId, retryMs);
  if (seen.status !== 'ok') {
    throw new SpikeError(
      `${client.envName} does not see the new private test list (${seen.detail ?? ''}), so the check that ` +
        `${TEST_REPO_ENV} is in none of your lists was incomplete. Stopping before any change to the test repo.`,
    );
  }
}

// GitHub allows at most 32 lists [report section 1]; a full account would make creates fail
// for a reason unrelated to the permission under test, so spikes stop before any mutation.
export async function requireFreeSlots(client: Client, needed: number): Promise<void> {
  const used = (await fetchLists(client)).length;
  if (MAX_LISTS - used < needed) {
    throw new SpikeError(`Not enough free list slots: this spike needs ${needed} of the ${MAX_LISTS}-list limit. Nothing was changed.`);
  }
}

// Ids of your own (non zz-spike) lists that already contain the repo.
export async function listsContaining(client: Client, repoId: string): Promise<readonly string[]> {
  const lists = (await fetchLists(client)).filter((list) => !list.name.startsWith(LIST_PREFIX));
  const hits = await sequential(lists, async (list) => ((await listHasItem(client, list.id, repoId)) ? [list.id] : []));
  return hits.flat();
}

// Preconditions of S2 and S3 (the .env.example rule), all read only: the test repo is
// not starred, is in none of your lists, and enough list slots are free. The result is
// always empty; S3 still sends it in every listIds as a second layer.
export async function requireCleanTestRepo(client: Client, target: RepoState, spike: string, slots: number): Promise<readonly string[]> {
  if (target.viewerHasStarred) {
    throw new SpikeError(`${TEST_REPO_ENV} is already starred. ${spike} needs a repo you have not starred. Nothing was changed.`);
  }
  const existing = await listsContaining(client, target.id);
  if (existing.length > 0) {
    throw new SpikeError(`${TEST_REPO_ENV} is already in one of your lists. Pick another repo. Nothing was changed.`);
  }
  await requireFreeSlots(client, slots);
  return existing;
}

export type Membership = { readonly inA: boolean; readonly inB: boolean };

// S2: after sending [B] alone, replace-all means the repo left A. Decisive only if the
// repo was in A before (inAAfterAdd) and is in B now; otherwise unknown (null).
export function listIdsReplaceAll(inAAfterAdd: boolean, afterB: Membership): boolean | null {
  return afterB.inB && inAAfterAdd ? !afterB.inA : null;
}

// ---------- list mutations ----------

const CREATE_LIST =
  'mutation($name: String!, $description: String) { createUserList(input: { name: $name, description: $description, isPrivate: true }) { list { id isPrivate } } }';
const UPDATE_LIST =
  'mutation($id: ID!, $description: String) { updateUserList(input: { listId: $id, description: $description, isPrivate: true }) { list { id } } }';
const SET_ITEM_LISTS =
  'mutation($itemId: ID!, $listIds: [ID!]!) { updateUserListsForItem(input: { itemId: $itemId, listIds: $listIds }) { lists { id } } }';
const DELETE_LIST = 'mutation($id: ID!) { deleteUserList(input: { listId: $id }) { clientMutationId } }';

export type Created = { readonly outcome: Outcome; readonly id: string | null };

// Creates a private zz-spike list. Any returned id is tracked for cleanup first.
export async function createList(client: Client, name: string, description: string, created: IdSet): Promise<Created> {
  if (!name.startsWith(LIST_PREFIX)) {
    throw new SpikeError(`Refused: test list names must start with ${LIST_PREFIX}`);
  }
  const res = await client.graphql(CREATE_LIST, { name, description });
  const id = dig(res.data, 'createUserList', 'list', 'id');
  if (typeof id === 'string') created.add(id);
  if (!res.ok || typeof id !== 'string') {
    return { outcome: failed(describeFailure(res)), id: null };
  }
  if (dig(res.data, 'createUserList', 'list', 'isPrivate') !== true) {
    throw new SpikeError('A test list was not created as private; stopping (cleanup deletes it).');
  }
  return { outcome: OK, id };
}

export async function updateListDescription(client: Client, listId: string, description: string): Promise<Outcome> {
  return outcomeOf(await client.graphql(UPDATE_LIST, { id: listId, description }));
}

// Sends the full set of lists for the item (listIds may be replace-all, see S2).
export function setItemLists(client: Client, itemId: string, listIds: readonly string[]): Promise<GqlResult> {
  return client.graphql(SET_ITEM_LISTS, { itemId, listIds: [...listIds] });
}

export async function deleteList(client: Client, listId: string, created: IdSet): Promise<Outcome> {
  const res = await client.graphql(DELETE_LIST, { id: listId });
  if (res.ok) created.remove(listId);
  return outcomeOf(res);
}

async function deleteWithAny(clients: readonly Client[], listId: string, created: IdSet): Promise<boolean> {
  return clients.reduce<Promise<boolean>>(async (previous, client) => {
    if (await previous) return true;
    try {
      return (await deleteList(client, listId, created)).status === 'ok';
    } catch {
      return false;
    }
  }, Promise.resolve(false));
}

// finally-step: deletes every tracked list, trying each client in turn.
export async function deleteTracked(clients: readonly Client[], created: IdSet): Promise<{ readonly remaining: number }> {
  await sequential(created.values(), (listId) => deleteWithAny(clients, listId, created));
  return { remaining: created.values().length };
}
