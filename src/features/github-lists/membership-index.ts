// Which GitHub Lists hold each repository (PRD 3.8, T4.10).

/** Node id -> the ids of the lists that hold it. */
export type MembershipIndex = ReadonlyMap<string, ReadonlySet<string>>;

export interface ListMembers {
  readonly listId: string;
  readonly items: readonly { readonly nodeId: string }[];
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const buildMembershipIndex: (lists: readonly ListMembers[]) => MembershipIndex =
  notImplemented;

export const listIdsOf: (index: MembershipIndex, nodeId: string | null) => readonly string[] =
  notImplemented;
