// Security review M2 and L10: a URL captured from the context menu or the popup can carry a
// sign-in secret: an OAuth `code` and `state`, an implicit-flow `#access_token=`, a magic-link
// token. Those parts leave before the URL is kept, so they never reach the database, an export
// or the Gist. A query parameter leaves when its name is a credential (`access_token`,
// `id_token`, `refresh_token`, `client_secret`, `password`, or any name ending in `_token`) with a
// value, or when its name often carries one (`code`, `token`, `state`, ...) and the value is long.
// A fragment leaves whole when one of its `key=value` parts would. Every other part keeps its exact
// spelling. Typed or pasted links are not touched: the user chose those.
export interface CleanUrl {
  readonly url: string;
  /** Whether anything was taken out. */
  readonly stripped: boolean;
}

const CREDENTIAL_NAMES: ReadonlySet<string> = new Set([
  'access_token',
  'id_token',
  'refresh_token',
  'client_secret',
  'password',
]);
const TOKEN_LIKE_NAMES: ReadonlySet<string> = new Set([
  'code',
  'token',
  'state',
  'auth',
  'ticket',
  'otp',
  'sig',
  'signature',
  'jwt',
  'session',
]);
/** A value this long under a token-like name is taken for a secret. */
const LONG_VALUE = 16;

function decodePart(raw: string): string {
  try {
    return decodeURIComponent(raw.replaceAll('+', ' '));
  } catch {
    return raw;
  }
}

/** Whether one raw `key=value` part of a query or fragment looks like a secret. */
function isSecretPart(part: string): boolean {
  const equals = part.indexOf('=');
  const name = decodePart(equals === -1 ? part : part.slice(0, equals)).toLowerCase();
  const value = equals === -1 ? '' : decodePart(part.slice(equals + 1));
  if (value === '') {
    return false;
  }
  return (
    CREDENTIAL_NAMES.has(name) ||
    name.endsWith('_token') ||
    (TOKEN_LIKE_NAMES.has(name) && value.length >= LONG_VALUE)
  );
}

function partsOf(text: string): readonly string[] {
  return text === '' ? [] : text.split('&');
}

function parse(url: string): URL | null {
  return URL.canParse(url) ? new URL(url) : null;
}

/** The URL without its token-like query parameters and fragment. */
export function stripSecretParts(url: string): CleanUrl {
  const parsed = parse(url);
  if (parsed === null) {
    return { url, stripped: false };
  }
  const query = partsOf(parsed.search.slice(1));
  const kept = query.filter((part) => !isSecretPart(part));
  const dropHash = partsOf(parsed.hash.slice(1)).some(isSecretPart);
  if (kept.length === query.length && !dropHash) {
    return { url, stripped: false };
  }
  const search = kept.length === 0 ? '' : `?${kept.join('&')}`;
  const hash = dropHash ? '' : parsed.hash;
  return { url: `${parsed.origin}${parsed.pathname}${search}${hash}`, stripped: true };
}
