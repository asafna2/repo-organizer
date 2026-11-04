// SPA navigation on github.com (T7.05, A18). GitHub changes pages without loading them: Turbo,
// React soft navigation and the history API each send their own signals, often several for one
// change, and the DOM keeps changing after the URL does. Every signal only marks the page as
// possibly changed; once nothing has happened for NAV_SETTLE_MS, `onPage` runs once: a
// `navigation` when the URL (without its hash) differs from the last rendered one, else a
// `content` render when GitHub sent new content for the same URL (a Turbo render, a soft-nav end)
// or the last render went stale (code review H1: its anchor was missing, or GitHub removed a
// piece or its anchor). This fixes the symptom of Remu #34 ("tags only show after a manual
// reload"), also when the list lands after the URL changed. A render that throws never stops the
// observer.
import { logger } from '@/shared/logger';

/** How long the page must be quiet before a render. */
export const NAV_SETTLE_MS = 150;

/** Signals of new content: a render even when the URL stayed the same. */
const CONTENT_SIGNALS = ['turbo:load', 'turbo:render', 'pjax:end', 'soft-nav:end'] as const;

/** `navigation`: a new URL (or the first page); `content`: new content at the same URL. */
export type PageChange = 'navigation' | 'content';

export interface NavigationOptions {
  /** On a settle at the same URL: whether the last render needs another one. */
  readonly stale?: () => boolean;
}

function pageUrl(): string {
  const { href, hash } = window.location;
  return hash === '' ? href : href.slice(0, -hash.length);
}

/** Listens to every signal: `signal` for a possible change, `content` for new content; a stop. */
function listen(signal: () => void, content: () => void): () => void {
  const mutations = new MutationObserver(signal);
  mutations.observe(document.documentElement, { childList: true, subtree: true });
  CONTENT_SIGNALS.forEach((name) => {
    document.addEventListener(name, content);
  });
  window.addEventListener('popstate', signal);
  return () => {
    mutations.disconnect();
    CONTENT_SIGNALS.forEach((name) => {
      document.removeEventListener(name, content);
    });
    window.removeEventListener('popstate', signal);
  };
}

/** Calls `onPage(url, change)` once for the current page and once per change; returns a stop. */
export function observeNavigation(
  onPage: (url: string, change: PageChange) => void,
  options: NavigationOptions = {},
): () => void {
  const stale = options.stale ?? (() => false);
  let rendered: string | null = null;
  let fresh = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const changeAt = (url: string): PageChange | null => {
    if (url !== rendered) {
      return 'navigation';
    }
    return fresh || stale() ? 'content' : null;
  };
  const render = (): void => {
    timer = null;
    const url = pageUrl();
    const change = changeAt(url);
    fresh = false;
    if (change === null) {
      return;
    }
    rendered = url;
    try {
      onPage(window.location.href, change);
    } catch {
      logger.warn('An injection render failed.');
    }
  };
  const signal = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(render, NAV_SETTLE_MS);
  };
  const content = (): void => {
    fresh = true;
    signal();
  };

  const unlisten = listen(signal, content);
  timer = setTimeout(render, NAV_SETTLE_MS);

  return () => {
    unlisten();
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
