// D66 (the canvas "Export and import of a tag"): the buttons under the head of a tag's view –
// "Rename" (round 29) and "Export" beside it – with one line of what happened last and, under them,
// the rename field or the export form, never both. The line is the rename's own, or a newer one of
// head-lines.ts: "Saved to your downloads: …" after an export, "Imported …" with Undo after an
// import of the tag. A tag that no longer exists (an import undone) still says its line. A rename
// or a merge done after it (also one that brought the view here) is newer: its line wins. After
// Undo the focus goes to the heading, as the button is gone.
import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { SECONDARY } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import { ACTION, TagRenameActions } from '@/features/tags/TagRename';
import type { TagRename } from '@/features/tags/use-tag-rename';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, DownloadIcon } from '@/shared/ui/icons';
import {
  clearHeadLine,
  setHeadLine,
  updateHeadLine,
  useHeadLine,
  type HeadLineEntry,
  type ImportedLine,
} from './head-lines';
import { TagExportForm } from './TagExportForm';
import { undoTagImport, type UndoOutcome } from './tag-import-apply';
import type { ExportSaved } from './use-tag-export';

function ExportedLine(props: { readonly saved: ExportSaved }): ReactElement {
  const { t } = useT();
  const { saved } = props;
  const what = t('tagShare.export.savedWhat', {
    repos: t('tagShare.count.repos', { count: saved.repos }),
    notes: t('tagShare.count.notes', { count: saved.notes }),
    links: t('tagShare.count.links', { count: saved.links }),
  });
  const more = [
    saved.privates > 0 ? t('tagShare.export.savedPrivate', { count: saved.privates }) : null,
    saved.missing > 0 ? t('tagShare.export.savedMissing', { count: saved.missing }) : null,
  ].filter((line) => line !== null);
  return (
    <span className="flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-2 font-bold">
        <CheckIcon className="size-4 flex-none" />
        {t('tagShare.export.saved', { file: saved.fileName })}
      </span>
      <span className="text-sm text-ink2">{[what, ...more].join(' ')}</span>
    </span>
  );
}

function undoneText(t: ReturnType<typeof useT>['t'], outcome: UndoOutcome): string {
  const { failed, keptNotes, tagKept } = outcome;
  return [
    failed === 0 ? t('tagShare.import.undone') : t('tagShare.import.undoFailed', { count: failed }),
    keptNotes > 0 ? t('tagShare.import.undoneKept', { count: keptNotes }) : null,
    tagKept ? t('tagShare.import.undoneTagKept') : null,
  ]
    .filter((part) => part !== null)
    .join(' ');
}

function importedText(t: ReturnType<typeof useT>['t'], line: ImportedLine): string {
  if (typeof line.undo === 'object') {
    return undoneText(t, line.undo);
  }
  const counts = {
    name: line.tagName,
    repos: t('tagShare.count.repos', { count: line.repos }),
    notes: t('tagShare.count.notes', { count: line.notes }),
    links: t('tagShare.count.links', { count: line.links }),
  };
  return line.fresh === 0
    ? t('tagShare.import.done', counts)
    : t('tagShare.import.doneFresh', {
        ...counts,
        fresh: t('tagShare.count.fresh', { count: line.fresh }),
      });
}

function ImportedLineView(props: {
  readonly seq: number;
  readonly line: ImportedLine;
  readonly onUndone?: () => void;
}) {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const { seq, line, onUndone } = props;
  const running = useRef(false);
  const undo = async (): Promise<void> => {
    if (running.current) {
      return;
    }
    running.current = true;
    updateHeadLine(seq, { ...line, undo: 'running' });
    const outcome = await undoTagImport(stores, line.record);
    updateHeadLine(seq, { ...line, undo: outcome });
    onUndone?.();
  };
  return (
    <>
      <span className="inline-flex items-center gap-2 font-bold">
        <CheckIcon className="size-4 flex-none" />
        {importedText(t, line)}
      </span>
      {typeof line.undo === 'object' ? null : (
        <button
          type="button"
          disabled={line.undo === 'running'}
          onClick={() => void undo()}
          className={`${SECONDARY} disabled:cursor-default disabled:opacity-60`}
        >
          {t('tagShare.import.undo')}
        </button>
      )}
    </>
  );
}

function HeadLineView(props: {
  readonly entry: HeadLineEntry;
  readonly onUndone?: () => void;
}): ReactElement {
  const { line } = props.entry;
  return line.kind === 'exported' ? (
    <ExportedLine saved={line.saved} />
  ) : (
    <ImportedLineView
      seq={props.entry.seq}
      line={line}
      {...(props.onUndone === undefined ? {} : { onUndone: props.onUndone })}
    />
  );
}

/** The line alone, for a tag that no longer exists (after an import was undone). */
export function HeadLineOnly(props: { readonly tagId: string }): ReactElement | null {
  const entry = useHeadLine(props.tagId);
  return entry === null ? null : (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <HeadLineView entry={entry} />
    </div>
  );
}

export interface TagHeadActionsProps {
  readonly tag: Tag;
  /** How many repositories of the library have the tag, and their views. */
  readonly members: number;
  readonly memberViews: readonly RepoView[];
  readonly views: readonly RepoView[];
  readonly rename: TagRename;
  readonly openerRef: RefObject<HTMLButtonElement | null>;
  /** The heading of the view: the focus goes there after Undo. */
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
}

/** "Export" beside "Rename": it opens the form, and closes the rename field. */
function ExportButton(props: {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly expanded: boolean;
  readonly onClick: () => void;
}): ReactElement {
  const { t } = useT();
  const { buttonRef, expanded, onClick } = props;
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={expanded}
      onClick={onClick}
      className={ACTION}
    >
      <DownloadIcon className="size-4" />
      <span>{t('tagShare.export.button')}</span>
    </button>
  );
}

/** A rename or a merge done after the line (also one that brought the view here) is newer. */
function useNewerRename(tagId: string, done: TagRename['done']): void {
  useEffect(() => {
    if (done !== null) {
      clearHeadLine(tagId);
    }
  }, [done, tagId]);
}

export function TagHeadActions(props: TagHeadActionsProps): ReactElement {
  const { tag, rename } = props;
  // The form belongs to the tag it was opened on: another tag shown closes it (code review M7),
  // while the buttons stay, and so does the focus on them.
  const [exportingFor, setExportingFor] = useState<string | null>(null);
  const exporting = exportingFor === tag.id && !rename.open;
  const exportRef = useRef<HTMLButtonElement>(null);
  const entry = useHeadLine(tag.id);
  useNewerRename(tag.id, rename.done);
  const close = (): void => {
    setExportingFor(null);
    exportRef.current?.focus();
  };
  const onSaved = (saved: ExportSaved): void => {
    setHeadLine(tag.id, { kind: 'exported', saved });
    close();
  };
  const form = { tag, members: props.memberViews, views: props.views, onSaved, onClose: close };
  const toggle = (): void => {
    if (rename.open) {
      rename.close();
    }
    setExportingFor(exporting ? null : tag.id);
  };
  return (
    <TagRenameActions
      {...{ tag, rename, members: props.members, openerRef: props.openerRef }}
      actions={<ExportButton buttonRef={exportRef} expanded={exporting} onClick={toggle} />}
      newer={
        entry === null ? null : (
          <HeadLineView entry={entry} onUndone={() => props.headingRef.current?.focus()} />
        )
      }
      panel={exporting ? <TagExportForm key={tag.id} {...form} /> : null}
      onToggle={() => {
        setExportingFor(null);
        clearHeadLine(tag.id);
      }}
    />
  );
}
