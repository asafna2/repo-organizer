// D64 (S01, S5): the results of the library in the new look: the poster grid, or today's compact
// list and empty states in the bridge. In the grid, the repository whose follow-up is late or due
// today comes first at double width (due-lead.ts, DueCard.tsx), and every other card has its quick
// actions (CardActions.tsx), drawn on the card under the pointer and on the one in the tab order,
// except in selection mode, where the select box takes their corner.
// What an action did is said in the page's status, a failure in an alert. "Done" and every pick of
// the reminder take it from the first place: the grid notes which repository is leaving as the
// action is pressed, and once the first place changes away from it, puts the focus on the card
// that takes it, whether the data or the write's answer comes first. A failed write clears it.
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { BulkSelection } from '@/features/bulk/use-bulk-selection';
import { EmptyState } from '@/features/dashboard-ui/EmptyState';
import type { CardState } from '@/features/dashboard-ui/grid-props';
import { RepoGrid } from '@/features/dashboard-ui/RepoGrid';
import type { LibraryScreen } from '@/features/dashboard-ui/use-library-screen';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import type { RepoView } from '@/features/search/repo-view';
import { CardActions } from './CardActions';
import { DueCard } from './DueCard';
import { dueLead, leadFirst } from './due-lead';
import { renderPosterCard } from './PosterCard';
import { FADE_ROOM, POSTER_LAYOUT } from './poster-layout';

type EmptyKind = 'error' | 'loading' | 'none' | 'no-results';

function emptyKindOf(pane: LibraryScreen['pane']): EmptyKind | null {
  if (pane.readFailed) {
    return 'error';
  }
  if (pane.views === null) {
    return 'loading';
  }
  if (pane.views.length === 0) {
    return 'none';
  }
  return pane.shown.length === 0 ? 'no-results' : null;
}

export interface ResultsProps {
  readonly pane: LibraryScreen['pane'];
  readonly resetKey: string;
  readonly onClear: () => void;
  readonly bulk: BulkSelection;
  /** Opens a repository's details; `tags` puts the focus on their tag field. */
  readonly onOpenCard: (id: number, tags: boolean) => void;
}

interface Said {
  readonly text: string;
  readonly failed: boolean;
}

/** What the last action said, for the page's status or its alert. */
function SaidLine({ said }: { readonly said: Said | null }): ReactElement {
  return (
    <>
      <p role="status" className="sr-only">
        {said === null || said.failed ? '' : said.text}
      </p>
      <p role="alert" className={said?.failed === true ? 'rn-said' : 'sr-only'}>
        {said?.failed === true ? said.text : ''}
      </p>
    </>
  );
}

/**
 * Review AA: whether the focus may move to the card in the reminder's place: it is on the body
 * (the reminder took it away) or still in the grid, not where the user took it meanwhile (Ctrl K).
 */
function focusFree(grid: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || grid?.contains(active) === true;
}

/** The grid's order with the reminder of today first, and the focus once it leaves that place. */
function useLead(pane: LibraryScreen['pane']) {
  const { timeZone } = useFollowUpServices();
  const lead = useMemo(
    () => (pane.listMode === 'cards' ? dueLead(pane.shown, pane.now, timeZone) : null),
    [pane.listMode, pane.shown, pane.now, timeZone],
  );
  const repos = useMemo(() => leadFirst(pane.shown, lead), [pane.shown, lead]);
  const grid = useRef<HTMLDivElement>(null);
  const leaving = useRef<number | null>(null);
  const leadId = lead?.id ?? null;
  useEffect(() => {
    if (leaving.current !== null && leaving.current !== leadId) {
      leaving.current = null;
      if (focusFree(grid.current)) {
        grid.current?.querySelector<HTMLElement>('[data-nav-index="0"]')?.focus();
      }
    }
  }, [leadId]);
  const onLeave = (id: number | null): void => {
    leaving.current = id;
  };
  return { lead, repos, grid, onLeave };
}

function PosterResults(props: ResultsProps): ReactElement {
  const { pane, bulk, onOpenCard } = props;
  const [said, setSaid] = useState<Said | null>(null);
  const { lead, repos, grid, onLeave } = useLead(pane);
  const onSay = (text: string, failed: boolean): void => {
    setSaid({ text, failed });
  };
  const renderCard = (repo: RepoView, state: CardState) =>
    state.wide ? (
      <DueCard repo={repo} state={state} onSay={onSay} onLeave={onLeave} />
    ) : (
      renderPosterCard(repo, state)
    );
  // N6: only on the card under the pointer and the one in the tab order, never all of them.
  const renderActions = (repo: RepoView, state: CardState) =>
    state.wide || bulk.grid.active || !(state.tabbable || state.hovered) ? null : (
      <CardActions
        {...{ repo, onSay, onOpen: onOpenCard }}
        tabbable={state.tabbable}
        focusItem={state.focusItem}
      />
    );
  return (
    <div ref={grid} className="rn-grid">
      <SaidLine said={said} />
      <RepoGrid
        {...{ repos, currentId: pane.openId, revealKey: pane.revealKey, now: pane.now }}
        {...{ resetKey: props.resetKey, selection: bulk.grid, renderCard, renderActions }}
        onOpen={pane.onOpen}
        mode="cards"
        layout={POSTER_LAYOUT}
        scrollEnd={FADE_ROOM}
        wideFirst={lead !== null}
      />
    </div>
  );
}

export function Results(props: ResultsProps): ReactElement {
  const { pane } = props;
  const kind = emptyKindOf(pane);
  if (kind !== null) {
    return (
      <div className="rn-bridge rn-main-bridge">
        <EmptyState kind={kind} onClear={props.onClear} />
      </div>
    );
  }
  return pane.listMode === 'cards' ? (
    <PosterResults {...props} />
  ) : (
    <div className="rn-bridge rn-main-bridge rn-list">
      <RepoGrid
        {...{ repos: pane.shown, currentId: pane.openId, revealKey: pane.revealKey }}
        {...{ onOpen: pane.onOpen, now: pane.now, resetKey: props.resetKey }}
        selection={props.bulk.grid}
        mode="compact"
        scrollEnd={FADE_ROOM}
      />
    </div>
  );
}
