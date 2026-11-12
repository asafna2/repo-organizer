// What the injection mounts on each surface (T7.08, T7.09, T7.15, T7.24, PRD Phase 7 steps 6-8).
// Every mount is gated by the switches of `inject/context` (isInjectionShown): off globally or for
// the surface, nothing; hidden on this page, only the small "Show" button. A missing anchor leaves
// the page exactly as it is and is reported once for the Diagnostics screen. The badges of a list
// page come from one batched `annotations/byFullNames` request for every card of the page.
import type { ReactElement, ReactNode } from 'react';
import type { Locale } from '@/shared/i18n/locale';
import type { ResponseData } from '@/shared/messaging/protocol';
import type { InjectDiagnosticReport } from '@/shared/messaging/protocol-inject';
import type { AnnotationsClient } from './annotations-client';
import { InjectFrame, type InjectServices } from './inject-services';
import { isInjectionShown } from './inject-shown';
import { InjectShowButton, InjectToolbar, type PageAction } from './InjectToolbar';
import type { MountSpec, Mounter } from './mount';
import { pageKeyOf, type GitHubPage } from './page-detect';
import { RepoPagePanel } from './RepoPagePanel';
import { ReposTabBadges, shownOnReposTab } from './ReposTabBadges';
import {
  findListSlot,
  findMainContent,
  findRepoCards,
  findRepoPanelSlot,
  isKept,
} from './selectors';
import { StarsTabBadges, shownOnStarsTab } from './StarsTabBadges';

export type InjectContext = ResponseData<'inject/context'>;
type Surface = InjectDiagnosticReport['surface'];
type Anchor = InjectDiagnosticReport['anchor'];
type PageOf<K extends GitHubPage['kind']> = Extract<GitHubPage, { readonly kind: K }>;

export interface RenderScope {
  readonly locale: Locale;
  readonly services: InjectServices;
  readonly mounter: Mounter;
  readonly client: AnnotationsClient;
  readonly document: Document;
  /** False once a newer navigation started: a slow answer never paints over a newer page. */
  readonly isCurrent: () => boolean;
  readonly report: (surface: Surface, anchor: Anchor) => void;
  readonly onHide: PageAction;
  readonly onShow: PageAction;
  readonly onChanged: (fullName: string) => void;
  /**
   * Code review M4: the button that takes the lost focus as it mounts, after the person's Hide
   * ('show') or Show ('hide'); null for every render a navigation or a change starts.
   */
  readonly focus: 'show' | 'hide' | null;
}

type Slot = Pick<MountSpec, 'anchor' | 'placement'>;

function framed(scope: RenderScope, node: ReactNode): ReactElement {
  return (
    <InjectFrame services={scope.services} locale={scope.locale}>
      {node}
    </InjectFrame>
  );
}

function missing(scope: RenderScope, surface: Surface, anchor: Anchor): void {
  scope.mounter.clear();
  scope.report(surface, anchor);
}

async function renderListPage(scope: RenderScope, kind: 'stars-tab' | 'repos-tab'): Promise<void> {
  const cards = findRepoCards(scope.document);
  const slot = findListSlot(cards);
  if (slot === null) {
    missing(scope, kind, 'repo-cards');
    return;
  }
  const summaries = await Promise.all(cards.map((card) => scope.client.get(card.fullName)));
  if (!scope.isCurrent()) {
    return;
  }
  const shown = kind === 'stars-tab' ? shownOnStarsTab : shownOnReposTab;
  const Badge = kind === 'stars-tab' ? StarsTabBadges : ReposTabBadges;
  const keys = cards.flatMap((card, index) => {
    const summary = summaries[index] ?? null;
    if (summary === null || !shown(summary)) {
      return [];
    }
    const key = `badge:${card.fullName.toLowerCase()}`;
    const spec = { key, kind: 'badge', anchor: card.heading, placement: 'after' } as const;
    scope.mounter.mount(spec, framed(scope, <Badge summary={summary} />));
    return [key];
  });
  const toolbar = (
    <InjectToolbar count={keys.length} onHide={scope.onHide} focusHide={scope.focus === 'hide'} />
  );
  scope.mounter.mount(
    { key: 'toolbar', kind: 'toolbar', anchor: slot, placement: 'before' },
    framed(scope, toolbar),
  );
  scope.mounter.prune(new Set([...keys, 'toolbar']));
}

/**
 * Code review M3: where the panel `key` goes: where it is mounted while that anchor is in the page
 * and drawn, so a render after an edit never rebuilds it (open details and forms survive) when
 * another copy of the title became the drawn one; else where the title is now.
 */
function panelSlot(scope: RenderScope, key: string, fullName: string): Slot | null {
  const mounted = scope.mounter.slotOf(key);
  return mounted !== null && isKept(mounted.anchor)
    ? mounted
    : findRepoPanelSlot(scope.document, fullName);
}

/**
 * The panel of a repository page. The page asks for no badge summary of the repository here
 * (security review LOW-3): the panel asks for its own library state (`annotations/state`, D56),
 * whose summary since D59 is what its head draws: at most four folders and tags, a count and
 * whether there is a note. The note and the links wait for "Show details".
 */
function renderRepoPage(scope: RenderScope, page: PageOf<'repo-page'>): void {
  const key = `panel:${page.fullName.toLowerCase()}`;
  const slot = panelSlot(scope, key, page.fullName);
  if (slot === null) {
    missing(scope, 'repo-page', 'repo-title');
    return;
  }
  const panel = (
    <RepoPagePanel
      fullName={page.fullName}
      onHide={scope.onHide}
      onChanged={() => {
        scope.onChanged(page.fullName);
      }}
      focusHide={scope.focus === 'hide'}
    />
  );
  scope.mounter.mount({ key, kind: 'panel', ...slot }, framed(scope, panel));
  scope.mounter.prune(new Set([key]));
}

function renderOwnerPage(scope: RenderScope, page: PageOf<'owner-page'>): void {
  const main = findMainContent(scope.document);
  if (main === null) {
    missing(scope, 'owner-page', 'main');
    return;
  }
  scope.mounter.mount(
    { key: 'toolbar', kind: 'toolbar', anchor: main, placement: 'prepend' },
    framed(
      scope,
      <InjectToolbar owner={page.owner} onHide={scope.onHide} focusHide={scope.focus === 'hide'} />,
    ),
  );
  scope.mounter.prune(new Set(['toolbar']));
}

/** Where the "Show" button of a hidden page goes: where its toolbar or panel would be. */
function hiddenSlot(scope: RenderScope, page: GitHubPage): Slot | null {
  if (page.kind === 'stars-tab' || page.kind === 'repos-tab') {
    const list = findListSlot(findRepoCards(scope.document));
    return list === null ? null : { anchor: list, placement: 'before' };
  }
  if (page.kind === 'repo-page') {
    return findRepoPanelSlot(scope.document, page.fullName);
  }
  const main = page.kind === 'owner-page' ? findMainContent(scope.document) : null;
  return main === null ? null : { anchor: main, placement: 'prepend' };
}

/**
 * Everything injected leaves at once; only the small "Show" button stays (design note 5). On a
 * repository page it lines up with GitHub's content like the panel (try-out 2026-11-12: at the
 * edge of a wide window it was easy to miss).
 */
export function renderHidden(scope: RenderScope, page: GitHubPage): void {
  scope.mounter.clear();
  const slot = hiddenSlot(scope, page);
  if (slot === null) {
    return;
  }
  const button = <InjectShowButton onShow={scope.onShow} focus={scope.focus === 'show'} />;
  scope.mounter.mount(
    { key: 'show', kind: 'show', ...slot },
    framed(scope, page.kind === 'repo-page' ? <div className="ro-page">{button}</div> : button),
  );
}

/** Renders `page` under the switches of `context`. */
export async function renderSurface(
  scope: RenderScope,
  page: GitHubPage,
  context: InjectContext,
): Promise<void> {
  const key = pageKeyOf(page);
  const switches = { enabled: context.enabled, surfaces: context.surfaces };
  const hiddenPages = context.hiddenHere && key !== null ? [key] : [];
  if (!isInjectionShown({ ...switches, hiddenPages: [] }, page)) {
    scope.mounter.clear();
  } else if (!isInjectionShown({ ...switches, hiddenPages }, page)) {
    renderHidden(scope, page);
  } else if (page.kind === 'stars-tab' || page.kind === 'repos-tab') {
    await renderListPage(scope, page.kind);
  } else if (page.kind === 'repo-page') {
    renderRepoPage(scope, page);
  } else if (page.kind === 'owner-page') {
    renderOwnerPage(scope, page);
  }
}
