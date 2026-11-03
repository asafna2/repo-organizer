// T4.07, T4.08: the library's routes in the URL hash.

export const UNSORTED_ROUTE = '/unsorted';

export type LibraryPage =
  | { readonly kind: 'library' }
  | { readonly kind: 'folder'; readonly id: string }
  | { readonly kind: 'triage' };

export function folderRoute(id: string): string {
  throw new Error(`not implemented: ${id}`);
}

export function libraryPageOf(route: string): LibraryPage {
  throw new Error(`not implemented: ${route}`);
}
