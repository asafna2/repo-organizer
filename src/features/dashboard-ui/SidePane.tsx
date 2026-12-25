// The pane beside the list: the details of the open repository, or, on the repository route, a
// repository the library does not have (RepoMissing). Try-out 2026-11-12: a route with the "just
// saved" mark (the popup's quick save) waits a while for its repository instead, since the popup's
// write may reach this tab a moment after the route does; "not in your library" never flashes.
// D63: the details open an own fork's original and an original's forks through `onOpenRepo`.
import type { ReactElement } from 'react';
import { RepoMissing } from '@/features/saved/RepoMissing';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { RepoDetails } from './RepoDetails';
import { useGrace } from './use-grace';

/** How long a route with the "just saved" mark waits for its repository. */
export const SAVED_WAIT_MS = 3000;

export interface SidePaneProps {
  readonly open: RepoView | null;
  /** What the open details say first: the repository was just saved. */
  readonly notice: SavedMark | null;
  /** Whether the open details take the focus (code review M2). */
  readonly focus: boolean;
  /** The route's repository when the library does not have it, else null. */
  readonly missing: string | null;
  /** A key for each visit of a route with the "just saved" mark, else null. */
  readonly waitKey: string | null;
  readonly now: number;
  readonly onClose: () => void;
  /** Opens the route's repository once "Save in extension" saved it. */
  readonly onOpen: (id: number, notice: SavedMark) => void;
  /** D63: opens another repository's details from the open one's. */
  readonly onOpenRepo?: (id: number) => void;
  /** D63: own forks show their original's tags (settings.v1 `forkTags`). */
  readonly forkTags?: boolean;
}

const PANE =
  'flex w-full flex-col gap-3 border-s-2 border-frame p-6 min-[1150px]:w-auto ' +
  'min-[1150px]:flex-[1_1_360px]';

function RepoWaiting({ fullName }: { readonly fullName: string }): ReactElement {
  const { t } = useT();
  return (
    <aside aria-busy="true" className={PANE}>
      <p role="status" className="text-sm text-ink2 [overflow-wrap:anywhere]">
        {t('repoRoute.loading', { name: fullName })}
      </p>
    </aside>
  );
}

export function SidePane(props: SidePaneProps): ReactElement | null {
  const waiting = useGrace(props.waitKey, SAVED_WAIT_MS);
  if (props.open !== null) {
    return (
      <RepoDetails
        repo={props.open}
        {...{ notice: props.notice, focus: props.focus, now: props.now }}
        {...(props.onOpenRepo === undefined ? {} : { onOpenRepo: props.onOpenRepo })}
        {...(props.forkTags === undefined ? {} : { forkTags: props.forkTags })}
        onClose={props.onClose}
      />
    );
  }
  if (props.missing === null) {
    return null;
  }
  return waiting ? (
    <RepoWaiting fullName={props.missing} />
  ) : (
    <RepoMissing key={props.missing} fullName={props.missing} onSaved={props.onOpen} />
  );
}
