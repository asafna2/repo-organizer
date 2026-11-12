// Try-out 2026-11-12 (D58): the popup's quick save opens the saved repository in the dashboard at
// once, and its details say that it was just saved. The popup and the dashboard are different
// pages, so the news travels in the route: `#/repo/<owner>/<name>?saved=new` (or `exists` when
// the library had it already). It is never stored (the database schema stays as it is); the
// query parser ignores it like the visit mark, and any change of the query drops it.
import { z } from 'zod';
import type { DashboardRoute } from './open-dashboard';

/** The query parameter of the mark. */
export const SAVED_PARAM = 'saved';

const savedMarkSchema = z.enum(['new', 'exists']);

/** `new`: saved by this action; `exists`: the library had the repository already. */
export type SavedMark = z.infer<typeof savedMarkSchema>;

/** The route of a repository that was just saved, with the mark of how. */
export function savedRepoRoute(fullName: string, mark: SavedMark): DashboardRoute {
  return `#/repo/${fullName}?${SAVED_PARAM}=${mark}`;
}

/** The saved mark of a dashboard hash, or null without a valid one. */
export function savedMarkOf(hash: string): SavedMark | null {
  const start = hash.indexOf('?');
  if (start === -1) {
    return null;
  }
  const value = new URLSearchParams(hash.slice(start + 1)).get(SAVED_PARAM);
  const parsed = savedMarkSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Code review M1: the hash without the mark, its other parameters (the visit mark too) kept in
 * order. The details read the mark once; a reload, a restored session or Back then finds none.
 */
export function withoutSavedMark(hash: string): string {
  const start = hash.indexOf('?');
  if (start === -1) {
    return hash;
  }
  const params = [...new URLSearchParams(hash.slice(start + 1))];
  if (!params.some(([key]) => key === SAVED_PARAM)) {
    return hash;
  }
  const rest = new URLSearchParams(params.filter(([key]) => key !== SAVED_PARAM)).toString();
  return rest === '' ? hash.slice(0, start) : `${hash.slice(0, start)}?${rest}`;
}
