// T4.07, T4.08: the library's routes in the URL hash (PRD 3.1). `#/folders/:id` opens a folder
// with its subfolders (FolderView), `#/unsorted` the triage queue of the unsorted repositories
// (UnsortedQueue), and any other route of the library page is the library itself. A folder id
// is URL-safe (crypto.randomUUID, or an import's id that passed the record schema). Phase 5 adds
// `#/due`, the follow-up view (T5.07).
import { DUE_PAGE_ROUTE } from '@/features/follow-ups/due-route';

export const UNSORTED_ROUTE = '/unsorted';

const FOLDER_ROUTE = /^\/folders\/([\w-]{1,64})$/u;

export type LibraryPage =
  | { readonly kind: 'library' }
  | { readonly kind: 'folder'; readonly id: string }
  | { readonly kind: 'triage' }
  // Phase 5 (T5.07): the follow-up view at `#/due`.
  | { readonly kind: 'due' };

/** The route of folder `id`. */
export function folderRoute(id: string): string {
  return `/folders/${id}`;
}

/** What a route of the library page shows. */
export function libraryPageOf(route: string): LibraryPage {
  if (route === UNSORTED_ROUTE) {
    return { kind: 'triage' };
  }
  if (route === DUE_PAGE_ROUTE) {
    return { kind: 'due' };
  }
  const id = FOLDER_ROUTE.exec(route)?.[1];
  return id === undefined ? { kind: 'library' } : { kind: 'folder', id };
}
