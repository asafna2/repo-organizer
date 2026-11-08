// Parses the HTTP Link header that GitHub uses for pagination (RFC 8288), for example:
//   <https://api.github.com/user/starred?page=2>; rel="next", <...?page=50>; rel="last"
// PRD 3.5: the corpus follows rel="next" until the header has no next page.

/** GitHub's Link headers are a few hundred bytes; a longer one is skipped (security L4). */
export const MAX_LINK_HEADER_LENGTH = 8 * 1024;

/** Relation type (lower case) to URL, for example `{ next, last }`. */
export type LinkRelations = Readonly<Record<string, string>>;

// One link-value: a URL in angle brackets followed by `; name=value` parameters.
const LINK_VALUE = /<([^>]*)>\s*((?:;[^;,]*)*)/g;
const REL_PARAM = /;\s*rel\s*=\s*(?:"([^"]*)"|([^\s;,"]+))/i;

function relationsOf(params: string): readonly string[] {
  const match = REL_PARAM.exec(params);
  const value = match?.[1] ?? match?.[2] ?? '';
  return value
    .toLowerCase()
    .split(/\s+/)
    .filter((rel) => rel !== '');
}

export function parseLinkHeader(header: string | null | undefined): LinkRelations {
  if (header === null || header === undefined || header.length > MAX_LINK_HEADER_LENGTH) {
    return {};
  }
  const pairs = [...header.matchAll(LINK_VALUE)].flatMap(([, url = '', params = '']) =>
    url === '' ? [] : relationsOf(params).map((rel) => [rel, url] as const),
  );
  // Object.fromEntries keeps the last duplicate; reversing makes the first one win.
  return Object.fromEntries(pairs.toReversed());
}

/** The URL of one relation type, or null when the header has none. */
export function linkUrl(header: string | null | undefined, rel: string): string | null {
  return parseLinkHeader(header)[rel.toLowerCase()] ?? null;
}
