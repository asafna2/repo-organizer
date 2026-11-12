// The content script's controller (T7.08, T7.09, T7.27, PRD 3.1, 3.10). It asks the background for
// `inject/context` (the token's login, the language, the switches of this page) at start, a few
// times with a growing wait when nothing answers (try-out 2026-11-12), and on every navigation,
// then renders the surface of the page (surface-render.tsx). A navigation asks
// for the summaries again (code review M2); new content at the same URL renders again with what
// the page already has (H1), and a missing anchor is reported once per page, only when it is still
// missing on the recheck (page-watch.ts). It follows GitHub's color mode (D53). "Hide" sends the
// key of the page that was shown (security review L3) and removes everything at once; "Show"
// brings it back. After a change in the panel, the summary of that repository is asked for again;
// an answer that lands after the person left the page renders nothing (M1).
import type { MessageKey } from '@/shared/i18n/en';
import { logger } from '@/shared/logger';
import type { MessageResponse } from '@/shared/messaging/protocol';
import type { InjectDiagnosticReport } from '@/shared/messaging/protocol-inject';
import { createAnnotationsClient, type AnnotationsClient } from './annotations-client';
import { watchGitHubColorMode, type ColorMode, type ColorModeWatchDeps } from './github-color-mode';
import { defaultServices, type InjectServices } from './inject-services';
import type { SurfaceHandlers } from './inject-router';
import { createInjectStyleSheet } from './inject-styles';
import { createMounter, type Mounter } from './mount';
import type { PageChange } from './nav-observer';
import { pageKeyOf, type GitHubPage } from './page-detect';
import { createPageWatch } from './page-watch';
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
  /** Waits between two asks for the context; a timer by default. */
  readonly wait?: (ms: number) => Promise<void>;
  /** Ends an ask for the context that got no answer (code review L3); a timer by default. */
  readonly deadline?: (ms: number) => Promise<void>;
}

export { REPORT_AFTER_MS } from './page-watch';

/** The waits before each new ask for the context: five asks over about ten seconds. */
export const CONTEXT_RETRY_DELAYS_MS: readonly number[] = [1000, 2000, 3000, 4000];
/** How long one ask for the context may go unanswered (code review L3). */
export const CONTEXT_ASK_TIMEOUT_MS = 5000;

function timer(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

type Wait = (ms: number) => Promise<void>;

/** One ask for the context, given up as unanswered at its deadline (code review L3). */
function askOnce(
  services: InjectServices,
  deadline: Wait,
): Promise<MessageResponse<InjectContext>> {
  const unanswered = deadline(CONTEXT_ASK_TIMEOUT_MS).then((): MessageResponse<InjectContext> => ({
    success: false,
    error: 'errors.messaging.unavailable',
  }));
  return Promise.race([services.send('inject/context', {}), unanswered]);
}

/**
 * Try-out 2026-11-12: the first context, asked again after each wait of `delays` (a service worker
 * that is still starting, or one the browser just woke, may answer nothing), then null for good.
 */
async function askContext(
  services: InjectServices,
  waits: { readonly wait: Wait; readonly deadline: Wait },
  delays: readonly number[],
): Promise<InjectContext | null> {
  const answer = await askOnce(services, waits.deadline);
  if (answer.success) {
    return answer.data;
  }
  const [delay, ...rest] = delays;
  if (delay === undefined) {
    logger.warn('The background did not answer the injection context.');
    return null;
  }
  await waits.wait(delay);
  return askContext(services, waits, rest);
}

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
  /** Ends an unanswered ask for the context (code review L3). */
  readonly deadline: Wait;
}

/**
 * `navigation`: a new page (a fresh context, and the summaries asked again, code review M2);
 * `content`: the same page with new DOM (its context and summaries kept); `refresh`: the same page
 * after the person changed something (a fresh context, the changed summary asked again).
 */
type RenderKind = PageChange | 'refresh';

interface Actions {
  readonly locale: () => InjectContext['locale'];
  readonly isLatest: (mine: number) => boolean;
  /** Code review M1: whether `page` is still the page on screen. */
  readonly isShown: (page: GitHubPage) => boolean;
  /** A missing anchor of render `mine`; reported only once the recheck is due (H1). */
  readonly missed: (mine: number, surface: Surface, anchor: Anchor) => void;
  readonly render: (page: GitHubPage, kind?: RenderKind, focus?: Focus) => void;
  readonly setHidden: (page: GitHubPage, hidden: boolean) => Promise<MessageKey | null>;
}

type Surface = InjectDiagnosticReport['surface'];
type Anchor = InjectDiagnosticReport['anchor'];
type Focus = RenderScope['focus'];

function scopeOf(
  parts: Parts,
  actions: Actions,
  page: GitHubPage,
  mine: number,
  focus: Focus = null,
): RenderScope {
  return {
    focus,
    locale: actions.locale(),
    services: parts.services,
    mounter: parts.mounter,
    client: parts.client,
    document: parts.doc,
    isCurrent: () => actions.isLatest(mine),
    report: (surface, anchor) => {
      actions.missed(mine, surface, anchor);
    },
    onHide: () => actions.setHidden(page, true),
    onShow: () => actions.setHidden(page, false),
    onChanged: (fullName) => {
      parts.client.invalidate([fullName]);
      if (actions.isShown(page)) {
        actions.render(page, 'refresh');
      }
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

/**
 * "Hide" or "Show"; the page changes on screen only while it is still the page shown (M1). The
 * button that comes in its place takes the lost focus (code review M4).
 */
async function hideOrShow(
  parts: Parts,
  actions: Actions,
  page: GitHubPage,
  hidden: boolean,
  next: () => number,
): Promise<MessageKey | null> {
  const error = await sendHidden(parts, page, hidden);
  if (error === null && actions.isShown(page) && hidden) {
    renderHidden(scopeOf(parts, actions, page, next(), 'show'), page);
  } else if (error === null && actions.isShown(page)) {
    actions.render(page, 'refresh', 'hide');
  }
  return error;
}

type ContextAnswer = MessageResponse<InjectContext>;

/**
 * The context of each render: asked again for a navigation or a refresh; kept for new content on
 * the same page, unless an answer is still on its way: then that answer, so a re-render that
 * comes first never paints a new page with the old page's switches (`hiddenHere`).
 */
function createContextSource(parts: Parts, first: InjectContext) {
  let known = first;
  let asking: Promise<ContextAnswer> | null = null;
  return {
    known: () => known,
    keep: (context: InjectContext) => {
      known = context;
    },
    for: (kind: RenderKind): Promise<ContextAnswer> => {
      if (kind === 'content') {
        return asking ?? Promise.resolve({ success: true, data: known });
      }
      const answer = askOnce(parts.services, parts.deadline);
      const done = () => {
        asking = asking === answer ? null : asking;
      };
      asking = answer;
      answer.then(done, done);
      return answer;
    },
  };
}

interface RenderLoop {
  readonly context: () => InjectContext;
  readonly isLatest: (mine: number) => boolean;
  /** Starts a newer render: every older one stops painting. */
  readonly next: () => number;
  readonly run: (
    mine: number,
    kind: RenderKind,
    paint: (ctx: InjectContext) => Promise<void>,
  ) => void;
  readonly settled: () => Promise<void>;
}

/** The latest context and the order of renders: a slow answer never paints over a newer page. */
function createRenderLoop(parts: Parts, first: InjectContext): RenderLoop {
  const contexts = createContextSource(parts, first);
  let sequence = 0;
  let current: Promise<void> = Promise.resolve();
  return {
    context: contexts.known,
    isLatest: (mine) => mine === sequence,
    next: () => {
      sequence += 1;
      return sequence;
    },
    run: (mine, kind, paint) => {
      current = (async () => {
        const answer = await contexts.for(kind);
        if (mine === sequence && !answer.success) {
          parts.mounter.clear();
        } else if (mine === sequence && answer.success) {
          contexts.keep(answer.data);
          await paint(answer.data);
        }
      })().catch(() => {
        logger.warn('An injection render failed.');
      });
    },
    settled: () => current,
  };
}

function createController(parts: Parts, first: InjectContext) {
  const loop = createRenderLoop(parts, first);
  const watch = createPageWatch();
  const actions: Actions = {
    locale: () => loop.context().locale,
    isLatest: loop.isLatest,
    isShown: watch.isShown,
    missed: (mine, surface, anchor) => {
      if (watch.miss(mine)) {
        parts.report(surface, anchor);
      }
    },
    render: (page, kind = 'navigation', focus = null) => {
      if (kind === 'navigation') {
        parts.client.invalidate();
        watch.start(page, () => {
          actions.render(page, 'content');
        });
      }
      const mine = loop.next();
      loop.run(mine, kind, async (context) => {
        await renderSurface(scopeOf(parts, actions, page, mine, focus), page, context);
        watch.rendered(mine);
      });
    },
    setHidden: (page, hidden) => hideOrShow(parts, actions, page, hidden, loop.next),
  };
  return {
    render: actions.render,
    leave: (): void => {
      loop.next();
      watch.stop();
      parts.mounter.clear();
    },
    stale: () => watch.missing() || parts.mounter.stale(),
    viewerLogin: () => loop.context().viewerLogin,
    settled: loop.settled,
  };
}

/** What every render of the tab shares, from `deps` or the real ones. */
function partsOf(deps: InjectionAppDeps, services: InjectServices, deadline: Wait): Parts {
  const doc = deps.document ?? document;
  return {
    services,
    doc,
    deadline,
    report: createReporter(services, doc),
    mounter: deps.mounter ?? createMounter({ sheet: createInjectStyleSheet(), document: doc }),
    client:
      deps.client ??
      createAnnotationsClient({
        send: (fullNames) => services.send('annotations/byFullNames', { fullNames }),
      }),
  };
}

/** Starts the injected UI of this tab; null when the background does not answer at all. */
export async function createInjectionApp(
  deps: InjectionAppDeps = {},
): Promise<InjectionApp | null> {
  const services = deps.services ?? defaultServices();
  const deadline = deps.deadline ?? timer;
  const first = await askContext(
    services,
    { wait: deps.wait ?? timer, deadline },
    CONTEXT_RETRY_DELAYS_MS,
  );
  if (first === null) {
    return null;
  }
  const parts = partsOf(deps, services, deadline);
  const controller = createController(parts, first);
  const stopMode = (deps.watchColorMode ?? watchGitHubColorMode)(
    (mode) => {
      services.mode.set(mode);
    },
    {
      root: parts.doc.documentElement,
      onMissing: () => {
        parts.report('any', 'html-color-mode', 'missing-color-mode');
      },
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
    stale: controller.stale,
    settled: controller.settled,
    stop: () => {
      stopMode();
      parts.mounter.clear();
    },
  };
}
