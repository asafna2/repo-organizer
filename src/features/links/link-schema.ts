// The one link schema (FR-17, PRD 3.10, R21, T3.16): every link from the UI, an import file, the
// Gist or a message passes these rules before it is stored or shown. Normalization trims the
// input and adds `https://` when no scheme was typed; then the text is parsed with `URL` and only
// the parsed `protocol` is trusted: http and https pass, every other scheme (javascript, data,
// file, chrome, blob, about, chrome-extension, ...) is refused in any case and after any spaces.
// A URL with a user name or a password is refused too. The stored value is the parser's `href`,
// at most 2,048 characters; a title has at most 200, and an empty title becomes the hostname. A
// title loses its control characters and bidi controls, which could reorder or hide the text
// around it, on every path: the store and a file record alike (review M6).
import { z } from 'zod';
import type { Link } from '@/shared/db/types';
import {
  USER_DATA_LIMITS,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
  syncMetaShape,
} from '@/shared/db/user-schema';
import { err, ok, type Result } from '@/shared/result';

export const LINK_URL_MAX = USER_DATA_LIMITS.linkUrl;
export const LINK_TITLE_MAX = USER_DATA_LIMITS.linkTitle;

export type LinkUrlIssue = 'empty' | 'invalid' | 'scheme' | 'credentials' | 'too-long';

const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
// A scheme as typed: letters first. `host:port` (for example `localhost:3000`) is not one.
const SCHEME = /^[a-z][a-z\d+.-]*:/iu;
const HOST_AND_PORT = /^[^:/?#\s]+:\d+(?:[/?#]|$)/u;
const WHITESPACE_RUNS = /\s+/gu;
const SPACE_RUNS = / {2,}/gu;
// Control characters, and the bidi marks, embeddings, overrides and isolates (U+061C, U+200E,
// U+200F, U+202A-U+202E, U+2066-U+2069). Other format characters (ZWJ in emoji) stay.
const TITLE_INVISIBLE = /[\p{Cc}؜‎‏‪-‮⁦-⁩]/gu;

function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

function withScheme(trimmed: string): string {
  return SCHEME.test(trimmed) && !HOST_AND_PORT.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** The normalized `href`, or why the input cannot be a link. Never fetches anything. */
export function normalizeLinkUrl(input: string): Result<string, LinkUrlIssue> {
  const trimmed = input.trim();
  if (trimmed === '') {
    return err('empty');
  }
  const url = parseUrl(withScheme(trimmed));
  if (url === null) {
    return err('invalid');
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    return err('scheme');
  }
  if (url.username !== '' || url.password !== '') {
    return err('credentials');
  }
  if (url.hostname === '') {
    return err('invalid');
  }
  return url.href.length > LINK_URL_MAX ? err('too-long') : ok(url.href);
}

/**
 * The address a stored link may open (the user's feedback, 2026-11-12: the popup shows the links
 * as stored): its parsed `href` when the scheme is http or https, else null, and the link stays
 * text. Unlike normalizeLinkUrl it adds nothing, so a bare `example.com` stays text too. Code
 * review P-L4: nor may it carry a user name or a password, which could make its text lie about its
 * host (`https://github.com@evil.example/`), as the store refuses them.
 */
export function openableLinkUrl(url: string): string | null {
  const parsed = parseUrl(url);
  if (parsed === null || parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  return ALLOWED_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
}

/** The hostname of a URL (what search and the kind use), never its path or query; '' if none. */
export function linkHost(url: string): string {
  return parseUrl(url)?.hostname ?? '';
}

/** The title trimmed with single spaces, without control and bidi characters. */
export function cleanLinkTitle(title: string): string {
  return title
    .replace(WHITESPACE_RUNS, ' ')
    .replace(TITLE_INVISIBLE, '')
    .replace(SPACE_RUNS, ' ')
    .trim();
}

/** Whether `url` says more than its host: a path, a query, a fragment, a user or a password. */
function saysMoreThanHost(url: URL): boolean {
  return (
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.username !== '' ||
    url.password !== ''
  );
}

/**
 * Security review M2 (D60): the web address `title` holds when it is one that says more than its
 * host. Chrome names a page without a title by its address, query and all (a raw file opened with
 * `?token=`), and a capture keeps the tab's title. Text that names no place on the web is no
 * address: no http(s) scheme of its own, and a host with no dot and no port (`v2/notes`), or a
 * host that cannot be one (`Part 1/2`).
 */
export function titleAddress(title: string): URL | null {
  const trimmed = title.trim();
  const url = trimmed === '' ? null : parseUrl(withScheme(trimmed));
  if (url === null || !ALLOWED_PROTOCOLS.has(url.protocol) || url.hostname === '') {
    return null;
  }
  const named = SCHEME.test(trimmed) || url.hostname.includes('.') || url.port !== '';
  return named && saysMoreThanHost(url) ? url : null;
}

/**
 * Security review M2 (D60): the title of a link as a github.com page may get it. In place of a
 * title that is an address it sends `host`, the link's own (already checked for the answer), so a
 * path or a query never leaves the background; no title when that host is too long for one.
 */
export function sentLinkTitle(title: string, host: string): string {
  if (titleAddress(title) === null) {
    return title;
  }
  return host.length <= LINK_TITLE_MAX ? host : '';
}

/** The clean title (cleanLinkTitle); an empty one becomes the hostname of `url`. */
export function normalizeLinkTitle(
  title: string | undefined,
  url: string,
): Result<string, 'title-too-long'> {
  const clean = cleanLinkTitle(title ?? '');
  if (clean.length > LINK_TITLE_MAX) {
    return err('title-too-long');
  }
  return ok(clean === '' ? linkHost(url).slice(0, LINK_TITLE_MAX) : clean);
}

/** A link URL at a boundary: the normalized href, or an issue whose message is the reason. */
export const linkUrlSchema = z.string().transform((value, ctx) => {
  const normalized = normalizeLinkUrl(value);
  if (!normalized.success) {
    ctx.addIssue({ code: 'custom', message: normalized.error });
    return z.NEVER;
  }
  return normalized.data;
});

/** A link as a user, a file or a message gives it: `{ url, title? }`, normalized. */
export const linkInputSchema = z
  .object({ url: linkUrlSchema, title: z.string().optional() })
  .transform(({ url, title }, ctx) => {
    const normalized = normalizeLinkTitle(title, url);
    if (!normalized.success) {
      ctx.addIssue({ code: 'custom', message: normalized.error, path: ['title'] });
      return z.NEVER;
    }
    return { url, title: normalized.data };
  });

/** A stored URL must already be in normalized form: normalizing it again changes nothing. */
const storedUrlSchema = z
  .string()
  .max(LINK_URL_MAX)
  .refine((url) => {
    const normalized = normalizeLinkUrl(url);
    return normalized.success && normalized.data === url;
  });

/** A `links` record: exactly one owner (a repository or a folder), a normalized URL. */
export const linkRecordSchema: z.ZodType<Link> = z
  .object({
    id: recordIdSchema,
    repoId: repoIdSchema.nullable(),
    folderId: recordIdSchema.nullable(),
    url: storedUrlSchema,
    title: z.string().transform(cleanLinkTitle).pipe(z.string().min(1).max(LINK_TITLE_MAX)),
    position: z.number(),
    createdAt: isoDateTimeSchema,
    ...syncMetaShape,
  })
  .refine((link) => (link.repoId === null) !== (link.folderId === null), {
    message: 'A link has exactly one owner.',
    path: ['repoId'],
  })
  .readonly();
