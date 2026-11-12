// The user's feedback (2026-11-12, with a screenshot of the popup on their own repository's page):
// "In your library" alone was not clear. A repository of the library now says so in full ("This
// repo is already in your library", or "The linked repo ..." for a right-clicked link), with one
// quiet line of its folders and tags below (RepoSummaryLine). "Edit" opens its details in the
// dashboard as before, and "Notes and links" beside it unfolds its note and links, read-only, in
// the popup's scrolling middle (RepoNotesLinks). The part it names is always there, hidden while
// folded, so `aria-controls` always points at it; the button keeps its place, and so the focus.
import { useId, useState, type ReactElement } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, ChevronIcon } from '@/shared/ui/icons';
import type { LinkStore } from './link-store';
import { POPUP_PRIMARY, POPUP_SECONDARY } from './popup-buttons';
import { RepoNotesLinks } from './RepoNotesLinks';
import { repoSummaryOf } from './repo-summary';
import { RepoSummaryLine } from './RepoSummaryLine';

export interface RepoInLibraryProps {
  readonly entry: RepoView;
  /** Code review L3: the repository of a right-clicked link, not of the page. */
  readonly linked: boolean;
  readonly links: LinkStore;
  readonly onEdit: (entry: RepoView) => void;
}

function StateLines(props: Pick<RepoInLibraryProps, 'entry' | 'linked'>): ReactElement {
  const { t, locale } = useT();
  const { tree } = useFolderInfo();
  const summary = repoSummaryOf(props.entry, tree, locale);
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-center gap-1.5 font-bold">
        <CheckIcon className="size-[17px] flex-none" />
        <span>{t(props.linked ? 'popup.repo.inLibraryLinked' : 'popup.repo.inLibrary')}</span>
      </p>
      {summary === null ? null : <RepoSummaryLine summary={summary} />}
    </div>
  );
}

export function RepoInLibrary(props: RepoInLibraryProps): ReactElement {
  const { t } = useT();
  const { entry } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <>
      <StateLines entry={entry} linked={props.linked} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            props.onEdit(entry);
          }}
          className={POPUP_PRIMARY}
        >
          {t('popup.repo.edit')}
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setOpen((shown) => !shown);
          }}
          className={POPUP_SECONDARY}
        >
          <span>{t('popup.repo.notesLinks')}</span>
          <ChevronIcon className={`size-4 flex-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id={panelId} hidden={!open}>
        {open ? <RepoNotesLinks repoId={entry.id} note={entry.note} store={props.links} /> : null}
      </div>
    </>
  );
}
