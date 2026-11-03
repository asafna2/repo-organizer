// How many repositories carry each topic or language (FR-11, T6.09).

export interface TermSource {
  readonly id: number;
  readonly topics: readonly string[];
  readonly language: string | null;
}

export type TermKind = 'language' | 'topic';

export interface TermCount {
  readonly term: string;
  readonly label: string;
  readonly kinds: readonly TermKind[];
  readonly repoIds: readonly number[];
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const countTerms: (repos: readonly TermSource[]) => readonly TermCount[] = notImplemented;
