export type LinkRelations = Readonly<Record<string, string>>;

export function parseLinkHeader(header: string | null | undefined): LinkRelations {
  throw new Error(`not implemented: ${String(header)}`);
}

export function linkUrl(header: string | null | undefined, rel: string): string | null {
  throw new Error(`not implemented: ${String(header)} ${rel}`);
}
