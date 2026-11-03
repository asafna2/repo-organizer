export const LINK_KINDS = [] as const;

export type LinkKind = string;

export function linkKind(url: string): LinkKind {
  throw new Error(`not implemented: ${url}`);
}
