// The API base URL of the GitHub clients (PRD 3.5, security review M1), apart from the REST client
// so that file stays small (round 4): GitHub, or in E2E, development and test builds only the
// build's WXT_GITHUB_API_BASE, which must be https or http on a loopback host.
import { z } from 'zod';

export const DEFAULT_API_BASE = 'https://api.github.com';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

function isAllowedBase(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  const secure =
    url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  return secure && url.username === '' && url.password === '' && url.search === '' && !url.hash;
}

const apiBaseSchema = z
  .string()
  .refine(isAllowedBase)
  .transform((value) => new URL(value).href.replace(/\/+$/, ''));

/**
 * The API base URL: `raw` (the build's `WXT_GITHUB_API_BASE`; E2E builds point it at a local
 * mock server, A3) or GitHub. An invalid value throws, so a misconfigured build fails loudly
 * instead of quietly calling the real API.
 */
export function resolveApiBase(raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_API_BASE;
  }
  const parsed = apiBaseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RangeError('WXT_GITHUB_API_BASE must be an https URL, or http on a loopback host.');
  }
  return parsed.data;
}

/**
 * Security review M1: the build modes that may read WXT_GITHUB_API_BASE. A release build always
 * talks to GitHub, whatever its environment held, so the token never goes to a local port.
 */
const API_BASE_OVERRIDE_MODES: ReadonlySet<string> = new Set(['e2e', 'development', 'test']);

/** The API base for a build mode: WXT_GITHUB_API_BASE in E2E, development and test builds only. */
export function apiBaseForMode(mode: unknown, raw: unknown): string {
  return typeof mode === 'string' && API_BASE_OVERRIDE_MODES.has(mode)
    ? resolveApiBase(raw)
    : DEFAULT_API_BASE;
}

/** The API base of this build (M1); the GraphQL client uses it too, so both reach one host. */
export function configuredApiBase(): string {
  const raw: unknown = import.meta.env.WXT_GITHUB_API_BASE;
  return apiBaseForMode(import.meta.env.MODE, raw);
}
