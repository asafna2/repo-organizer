// SPA navigation on github.com (T7.05, A18). GitHub changes pages without loading them: Turbo,
// React soft navigation and the history API each send their own signals, often several for one
// change, and the DOM keeps changing after the URL does. Every signal only marks the page as
// possibly changed; once nothing has happened for NAV_SETTLE_MS and the URL (without its hash)
// differs from the last rendered one, `onPage` runs exactly once. This fixes the symptom of Remu
// #34 ("tags only show after a manual reload"). A render that throws never stops the observer.
import { logger } from '@/shared/logger';

/** How long the page must be quiet before a render. */
export const NAV_SETTLE_MS = 150;

const DOCUMENT_SIGNALS = ['turbo:load', 'turbo:render', 'pjax:end', 'soft-nav:end'] as const;

function pageUrl(): string {
  const { href, hash } = window.location;
  return hash === '' ? href : href.slice(0, -hash.length);
}

/** `navigation`: a new URL (or the first page); `content`: new content at the same URL. */
export type PageChange = 'navigation' | 'content';

export interface NavigationOptions {
  /** On a settle at the same URL: whether the last render needs another one. */
  readonly stale?: () => boolean;
}

/** Calls `onPage(url)` once for the current page and once per later page; returns a stop. */
export function observeNavigation(
  onPage: (url: string, change: PageChange) => void,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the stale check lands with its fix.
  _options: NavigationOptions = {},
): () => void {
  let rendered: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const render = (): void => {
    timer = null;
    const url = pageUrl();
    if (url === rendered) {
      return;
    }
    rendered = url;
    try {
      onPage(window.location.href, 'navigation');
    } catch {
      logger.warn('An injection render failed.');
    }
  };
  const signal = (): void => {
    if (timer === null && pageUrl() === rendered) {
      return;
    }
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(render, NAV_SETTLE_MS);
  };

  const mutations = new MutationObserver(signal);
  mutations.observe(document.documentElement, { childList: true, subtree: true });
  DOCUMENT_SIGNALS.forEach((name) => {
    document.addEventListener(name, signal);
  });
  window.addEventListener('popstate', signal);
  timer = setTimeout(render, NAV_SETTLE_MS);

  return () => {
    mutations.disconnect();
    DOCUMENT_SIGNALS.forEach((name) => {
      document.removeEventListener(name, signal);
    });
    window.removeEventListener('popstate', signal);
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
