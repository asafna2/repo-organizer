// The content script's controller (T7.08, T7.09, T7.27, PRD 3.1, 3.10). It asks the background for
// `inject/context` (the token's login, the language, the switches of this page) at start and on
// every navigation, then renders the surface of the page (surface-render.tsx). It follows GitHub's
// color mode (D53) and reports a missing anchor or color mode once per page. "Hide" sends the key
// of the page that was shown (security review L3) and removes everything at once; "Show" brings it
// back. After a change in the panel, the summary of that repository is asked for again.
import type { MessageKey } from '@/shared/i18n/en';
import { logger } from '@/shared/logger';
import type { InjectDiagnosticReport } from '@/shared/messaging/protocol-inject';
import { createAnnotationsClient, type AnnotationsClient } from './annotations-client';
import { watchGitHubColorMode, type ColorMode, type ColorModeWatchDeps } from './github-color-mode';
import { defaultServices, type InjectServices } from './inject-services';
import type { SurfaceHandlers } from './inject-router';
import { createInjectStyleSheet } from './inject-styles';
import { createMounter, type Mounter } from './mount';
import { pageKeyOf, type GitHubPage } from './page-detect';
import {
  renderHidden,
  renderSurface,
  type InjectContext,
  type RenderScope,
} from './surface-render';

export interface InjectionAppDeps {
  readonly services?: InjectServices;
  readonly document?: Document;
  readonly mounter?: Mounter;
  readonly client?: AnnotationsClient;
  readonly watchColorMode?: (
    onMode: (mode: ColorMode) => void,
    deps: ColorModeWatchDeps,
  ) => () => void;
}

/** How long after a navigation a still missing anchor is reported (code review H1). */
export const REPORT_AFTER_MS = 2000;

export interface InjectionApp {
  /** One handler per surface, for `startInjection` (inject-router.ts). */
  readonly handlers: SurfaceHandlers;
  /** The token's login from the latest context, so the router tells the viewer's own tabs apart. */
  readonly viewerLogin: () => string | null;
  /** Whether the latest render missed its anchor or lost a piece (code review H1). */
  readonly stale: () => boolean;
  /** Resolves once the latest render is done. */
  readonly settled: () => Promise<void>;
  readonly stop: () => void;
}

type Report = (
  surface: InjectDiagnosticReport['surface'],
  anchor: InjectDiagnosticReport['anchor'],
  reason?: InjectDiagnosticReport['reason'],
) => void;

/** Reports each problem once per page URL; the background counts them (inject-settings.ts). */
function createReporter(services: InjectServices, doc: Document): Report {
  let reported: ReadonlySet<string> = new Set();
  return (surface, anchor, reason = 'missing-anchor') => {
    const id = `${doc.URL}|${surface}|${anchor}`;
    if (!reported.has(id)) {
      reported = new Set([...reported, id]);
      void services.send('inject/diagnostic', { surface, reason, anchor });
    }
  };
}

interface Parts {
  readonly services: InjectServices;
  readonly doc: Document;
  readonly mounter: Mounter;
  readonly client: AnnotationsClient;
  readonly report: Report;
}

interface Actions {
  readonly locale: () => InjectContext['locale'];
  readonly isLatest: (mine: number) => boolean;
  readonly render: (page: GitHubPage) => void;
  readonly setHidden: (page: GitHubPage, hidden: boolean) => Promise<MessageKey | null>;
}

function scopeOf(parts: Parts, actions: Actions, page: GitHubPage, mine: number): RenderScope {
  return {
    locale: actions.locale(),
    services: parts.services,
    mounter: parts.mounter,
    client: parts.client,
    document: parts.doc,
    isCurrent: () => actions.isLatest(mine),
    report: (surface, anchor) => {
      parts.report(surface, anchor);
    },
    onHide: () => actions.setHidden(page, true),
    onShow: () => actions.setHidden(page, false),
    onChanged: (fullName) => {
      parts.client.invalidate([fullName]);
      actions.render(page);
    },
  };
}

/** Sends the hide or show of the page that was rendered (review L3); null when it worked. */
async function sendHidden(
  parts: Parts,
  page: GitHubPage,
  hidden: boolean,
): Promise<MessageKey | null> {
  const pageKey = pageKeyOf(page);
  if (pageKey === null) {
    return 'errors.inject.otherPage';
  }
  const answer = await parts.services.send('inject/hidePage', { hidden, pageKey });
  return answer.success ? null : answer.error;
}

function createController(parts: Parts, first: InjectContext) {
  let context = first;
  let sequence = 0;
  let current: Promise<void> = Promise.resolve();
  const actions: Actions = {
    locale: () => context.locale,
    isLatest: (mine) => mine === sequence,
    render: (page) => {
      sequence += 1;
      const mine = sequence;
      current = (async () => {
        const answer = await parts.services.send('inject/context', {});
        if (mine === sequence && !answer.success) {
          parts.mounter.clear();
        } else if (mine === sequence && answer.success) {
          context = answer.data;
          await renderSurface(scopeOf(parts, actions, page, mine), page, context);
        }
      })().catch(() => {
        logger.warn('An injection render failed.');
      });
    },
    setHidden: async (page, hidden) => {
      const error = await sendHidden(parts, page, hidden);
      if (error === null && hidden) {
        sequence += 1;
        renderHidden(scopeOf(parts, actions, page, sequence), page);
      } else if (error === null) {
        actions.render(page);
      }
      return error;
    },
  };
  return {
    render: actions.render,
    leave: (): void => {
      sequence += 1;
      parts.mounter.clear();
    },
    viewerLogin: () => context.viewerLogin,
    settled: () => current,
  };
}

/** Starts the injected UI of this tab; null when the background does not answer. */
export async function createInjectionApp(
  deps: InjectionAppDeps = {},
): Promise<InjectionApp | null> {
  const services = deps.services ?? defaultServices();
  const first = await services.send('inject/context', {});
  if (!first.success) {
    return null;
  }
  const doc = deps.document ?? document;
  const report = createReporter(services, doc);
  const parts: Parts = {
    services,
    doc,
    report,
    mounter: deps.mounter ?? createMounter({ sheet: createInjectStyleSheet(), document: doc }),
    client:
      deps.client ??
      createAnnotationsClient({
        send: (fullNames) => services.send('annotations/byFullNames', { fullNames }),
      }),
  };
  const controller = createController(parts, first.data);
  const stopMode = (deps.watchColorMode ?? watchGitHubColorMode)(
    (mode) => {
      services.mode.set(mode);
    },
    {
      root: doc.documentElement,
      onMissing: () => report('any', 'html-color-mode', 'missing-color-mode'),
    },
  );
  return {
    handlers: {
      'stars-tab': controller.render,
      'repos-tab': controller.render,
      'repo-page': controller.render,
      'owner-page': controller.render,
      other: controller.leave,
    },
    viewerLogin: controller.viewerLogin,
    stale: () => false,
    settled: controller.settled,
    stop: () => {
      stopMode();
      parts.mounter.clear();
    },
  };
}
