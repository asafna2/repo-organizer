// T3.09, FR-03: the one tag vocabulary of every source. Each live tag is listed with the number of
// repositories that have it, and can be renamed (a clash with another live tag offers a merge),
// recolored or deleted from every repository after a second, explicit step. The list is live, so
// a change on the dashboard shows here at once.
import { liveQuery } from 'dexie';
import { useEffect, useId, useMemo, useState, type ReactElement } from 'react';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { useT } from '@/shared/i18n/use-t';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { TagManagerRow, type TagRowData } from './TagManagerRow';
import type { TagStore } from './tag-store';

export interface TagManagerProps {
  readonly db?: RepoOrganizerDb;
  readonly tagStore?: TagStore;
}

async function readRows(db: RepoOrganizerDb): Promise<readonly TagRowData[]> {
  const tags = await db.tags.orderBy('normalized').filter(isLive).toArray();
  const taggings = await db.repoTags.filter(isLive).toArray();
  const counts = Map.groupBy(taggings, (record) => record.tagId);
  return tags.map((tag) => ({ tag, count: counts.get(tag.id)?.length ?? 0 }));
}

function useTagRows(db: RepoOrganizerDb): readonly TagRowData[] | null {
  const [rows, setRows] = useState<readonly TagRowData[] | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => readRows(db)).subscribe({
      next: setRows,
      error: () => {
        logger.warn('The tags could not be read.');
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db]);
  return rows;
}

export function TagManager({ db = getDb(), tagStore }: TagManagerProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const store = useMemo(() => tagStore ?? createUserStores(db).tags, [db, tagStore]);
  const rows = useTagRows(db);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="font-display text-[26px]">
        {t('tags.manager.title')}
      </h2>
      {rows !== null && rows.length === 0 ? (
        <p className="text-ink2">{t('tags.manager.empty')}</p>
      ) : (
        <ul className="flex flex-col border-t border-line">
          {(rows ?? []).map((row) => (
            <TagManagerRow key={row.tag.id} row={row} store={store} />
          ))}
        </ul>
      )}
    </section>
  );
}
