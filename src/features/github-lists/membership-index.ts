// Which GitHub Lists hold each repository (PRD 3.8, GNF Q2; T4.10). GitHub has no field from a
// repository to its lists, so the index is built from a read of every list and its items:
// `Map<nodeId, Set<listId>>`. The import keeps it as the Lists snapshot; the "not in any list"
// filter and the write-back of Phase 9 read it.

/** Node id -> the ids of the lists that hold it. */
export type MembershipIndex = ReadonlyMap<string, ReadonlySet<string>>;

export interface ListMembers {
  readonly listId: string;
  readonly items: readonly { readonly nodeId: string }[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildMembershipIndex(lists: readonly ListMembers[]): MembershipIndex {
  const pairs = lists.flatMap((list) =>
    list.items.map((item) => [item.nodeId, list.listId] as const),
  );
  const byNode = Map.groupBy(pairs, ([nodeId]) => nodeId);
  return new Map(
    [...byNode].map(([nodeId, entries]) => [nodeId, new Set(entries.map(([, listId]) => listId))]),
  );
}

/** The lists that hold node `nodeId`, sorted; none for a node in no list or without an id. */
export function listIdsOf(index: MembershipIndex, nodeId: string | null): readonly string[] {
  return nodeId === null ? [] : [...(index.get(nodeId) ?? [])].toSorted(compareText);
}
