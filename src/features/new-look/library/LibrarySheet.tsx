// D64: the sheet at the library's side: the details of the open repository (NewRepoSheet.tsx), or
// today's notice for a repository the route asks for and the library does not have, or is still
// waiting for (SidePane.tsx). Review W: the notice closes as the details do, with its own button
// and Escape, by leaving the route for the library under it; as a modal (under 1100px) it takes
// the focus, the library behind it inert, and a press on the backdrop closes it too.
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { SidePane } from '@/features/dashboard-ui/SidePane';
import { TAB_ORDER_ITEM } from '@/features/dashboard-ui/use-grid-navigation';
import type { LibraryScreen } from '@/features/dashboard-ui/use-library-screen';
import { useT } from '@/shared/i18n/use-t';
import { Icon } from './icons';
import { NewRepoSheet } from './NewRepoSheet';
import { useSheetModal } from './use-narrow-window';
import { useSearchShortcut } from './use-search-shortcut';

/**
 * Whether the sheet shows and is a modal, its close, and the sidebar's search with Ctrl K. The
 * close is the details' own, or leaving the route for the notice; it gives the focus to the
 * grid's card in the tab order (the search when the grid is empty), which under the modal waits
 * until the library is out of inert. Review AB: under the modal the search is inert, so Ctrl K
 * closes the modal first.
 */
export function useLibrarySheet(screen: LibraryScreen) {
  const { open, listArea } = screen.opening;
  const searchRef = useRef<HTMLInputElement>(null);
  const refocus = (): void => {
    const card = listArea.current?.querySelector<HTMLElement>(TAB_ORDER_ITEM);
    (card ?? searchRef.current)?.focus();
  };
  const { leaveRepo } = screen.route;
  const close =
    open === null
      ? () => {
          refocus();
          leaveRepo();
        }
      : screen.opening.close;
  const sheet = open !== null || screen.missing !== null;
  const { modal, closeThen } = useSheetModal(sheet, close, refocus);
  useSearchShortcut(searchRef, modal ? closeThen : null);
  return { searchRef, sheet, modal, close };
}

function RouteSheet(props: {
  readonly modal: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const { modal, onClose } = props;
  const { t } = useT();
  const closer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modal) {
      closer.current?.focus();
    }
  }, [modal]);
  return (
    <div
      className="rn-sheet rn-sheet-plain rn-bridge"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="rn-sheet-plain-bar">
        <button ref={closer} type="button" onClick={onClose} className="rn-ib">
          <Icon name="x" />
          <span className="sr-only">{t('look.dialog.close')}</span>
        </button>
      </div>
      {props.children}
    </div>
  );
}

export interface LibrarySheetProps {
  readonly screen: LibraryScreen;
  readonly now: number;
  readonly forkTags: boolean;
  readonly tagsKey: number | null;
  readonly modal: boolean;
  readonly close: () => void;
}

/** The details of the open repository, or today's notice for one the route asks for. */
export function LibrarySheet(props: LibrarySheetProps): ReactElement | null {
  const { screen, now, close } = props;
  const { open, notice, focus } = screen.opening;
  if (open === null) {
    return screen.missing === null ? null : (
      <RouteSheet modal={props.modal} onClose={close}>
        <SidePane
          {...{ open: null, notice: null, focus, missing: screen.missing }}
          {...{ waitKey: screen.waitKey, now, onClose: close }}
          onOpen={screen.saves.fromPane}
        />
      </RouteSheet>
    );
  }
  return (
    <NewRepoSheet
      repo={open}
      now={now}
      notice={notice}
      focus={focus}
      onClose={close}
      onOpenRepo={screen.saves.fromDetails}
      forkTags={props.forkTags}
      tagsKey={props.tagsKey}
    />
  );
}
