// The router of the content script (D26, T7.10). Stub: specified by inject-router.test.ts.
import type { GitHubPage } from './page-detect';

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

export const routePage: (
  url: string,
  viewerLogin: string | null,
  handlers: SurfaceHandlers,
) => GitHubPage = () => ({ kind: 'other' });

export const startInjection: (options?: InjectionOptions) => () => void = () => () => undefined;
