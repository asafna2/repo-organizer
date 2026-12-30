// T3.09, FR-03: the one tag vocabulary of every source. Each live tag is listed with the number of
// repositories that have it, and can be renamed (a clash with another live tag offers a merge),
// recolored or deleted from every repository after a second, explicit step. The list is live, so
// a change on the dashboard shows here at once. Round 29: the settings opened at the tags (the tags'
// shelf's "Manage the tags") put the list's heading at the top of the screen, with the focus.
import { liveQuery } from 'dexie';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from 'react';
import { undoLocal } from '@/features/bulk/bulk-runs';
import { createTagActions, type TagActions } from '@/features/bulk/tag-actions';
import { UndoStatus, type BulkOutcome } from '@/features/bulk/UndoStatus';
import { createUserStores, uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { TagImportSection } from '@/features/tag-share/TagImportSection';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UndoLabel } from '@/shared/db/undo-types';
import { useT } from '@/shared/i18n/use-t';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { TagManagerRow, type TagRowData } from './TagManagerRow';
import type { TagStore } from './tag-store';

export interface TagManagerProps {
  readonly db?: RepoOrganizerDb;
  readonly tagStore?: TagStore;
  /** T6.06: the undoable delete and merge; on the database, with the page's stamp source. */
  readonly tagActions?: TagActions;
  /** Round 29: the page opened at the tags; the heading takes the focus at the top. */
  readonly focusOnOpen?: boolean;
  /**
   * D66: shows a tag in the library, after "Import a tag". Only the dashboard can (the options
   * page of the browser has no library, and the import's line with Undo lives in the dashboard),
   * so the import is offered only when it is given.
   */
  readonly onShowTag?: (tagId: string) => void;
}

async function readRows(db: RepoOrganizerDb): Promise<readonly TagRowData[]> {
  const tags = await db.tags.orderBy('normalized').filter(isLive).toArray();
  const taggings = await db.repoTags.filter(isLive).toArray();
  const counts = Map.groupBy(taggings, (record) => record.tagId);
  return tags.map((tag) => ({ tag, count: counts.get(tag.id)?.length ?? 0 }));
}

/** The rows, null until the first read, and whether the last read failed (review M4). */
function useTagRows(db: RepoOrganizerDb) {
  const [rows, setRows] = useState<readonly TagRowData[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(() => readRows(db)).subscribe({
      next: (next) => {
        setRows(next);
        setFailed(false);
      },
      error: () => {
        logger.warn('The tags could not be read.');
        setFailed(true);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db]);
  return { rows, failed };
}

/** T6.06: delete and merge go through the undo log; the status after one offers Undo. */
function useTagUndo(db: RepoOrganizerDb, tagActions: TagActions | undefined) {
  const { t } = useT();
  const deps = useMemo(() => ({ meta: uiSyncMeta(db) }), [db]);
  const actions = useMemo(() => tagActions ?? createTagActions(db, deps), [db, deps, tagActions]);
  const [outcome, setOutcome] = useState<BulkOutcome | null>(null);
  const undo = (entryId: string): void => {
    void undoLocal(db, deps, entryId, t).then(setOutcome);
  };
  const done = useCallback((entryId: string | null, label: UndoLabel) => {
    setOutcome(entryId === null ? null : { kind: 'applied', entryId, label });
  }, []);
  return { actions, outcome, undo, done };
}

/** The heading at the top of the screen, with the focus, when the page opened at the tags. */
function useOpenAt(heading: RefObject<HTMLHeadingElement | null>, focusOnOpen: boolean): void {
  useEffect(() => {
    if (focusOnOpen) {
      heading.current?.scrollIntoView({ block: 'start' });
      heading.current?.focus({ preventScroll: true });
    }
  }, [heading, focusOnOpen]);
}

export function TagManager(props: TagManagerProps): ReactElement {
  const { db = getDb(), tagStore, tagActions } = props;
  const { t } = useT();
  const headingId = useId();
  const store = useMemo(() => tagStore ?? createUserStores(db).tags, [db, tagStore]);
  const { rows, failed } = useTagRows(db);
  const undo = useTagUndo(db, tagActions);
  const { done } = undo;
  // Review M3: a deleted or merged tag's row goes away; the heading takes the focus.
  const heading = useRef<HTMLHeadingElement>(null);
  useOpenAt(heading, props.focusOnOpen === true);
  const onGone = useCallback(
    (entryId: string | null, label: UndoLabel) => {
      heading.current?.focus();
      done(entryId, label);
    },
    [done],
  );
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        ref={heading}
        id={headingId}
        tabIndex={-1}
        className="scroll-mt-6 font-display text-[26px]"
      >
        {t('tags.manager.title')}
      </h2>
      <p className="text-sm text-ink2">{t('history.tags')}</p>
      {props.onShowTag === undefined ? null : <TagImportSection onShowTag={props.onShowTag} />}
      <UndoStatus outcome={undo.outcome} onUndo={undo.undo} />
      {failed ? (
        <p role="alert" className="font-bold text-danger">
          {t('errors.tags.read')}
        </p>
      ) : null}
      {rows !== null && rows.length === 0 ? (
        <p className="text-ink2">{t('tags.manager.empty')}</p>
      ) : (
        <ul className="flex flex-col border-t border-line">
          {(rows ?? []).map((row) => (
            <TagManagerRow key={row.tag.id} {...{ row, store, onGone }} actions={undo.actions} />
          ))}
        </ul>
      )}
    </section>
  );
}
