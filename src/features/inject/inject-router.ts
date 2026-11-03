// The router of the content script (D26, T7.10): on every page change (nav-observer.ts) it
// detects the page (page-detect.ts) and calls the handler of that surface. The logic half of
// Phase 7 registers no visible handler, so the page stays as it is; the UI half adds the mounts.
import { observeNavigation } from './nav-observer';
import { detectPage, type GitHubPage } from './page-detect';

type PageOfKind<K extends GitHubPage['kind']> = Extract<GitHubPage, { readonly kind: K }>;

/** One handler per surface; a surface without one shows nothing. */
export type SurfaceHandlers = {
  readonly [K in GitHubPage['kind']]?: (page: PageOfKind<K>) => void;
};

export interface InjectionOptions {
  readonly handlers?: SurfaceHandlers;
  /** The token's login (from the background); null until known. */
  readonly viewerLogin?: () => string | null;
}

/** Calls the handler of the page at `url`; returns the page it detected. */
export function routePage(
  url: string,
  viewerLogin: string | null,
  handlers: SurfaceHandlers,
): GitHubPage {
  const page = detectPage(url, viewerLogin);
  const handler = handlers[page.kind] as ((detected: GitHubPage) => void) | undefined;
  handler?.(page);
  return page;
}

/** Starts routing every page of this tab; returns a function that stops. */
export function startInjection(options: InjectionOptions = {}): () => void {
  const handlers = options.handlers ?? {};
  const viewerLogin = options.viewerLogin ?? (() => null);
  return observeNavigation((url) => {
    routePage(url, viewerLogin(), handlers);
  });
}
