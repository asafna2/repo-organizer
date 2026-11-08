// Scaffold (try-out 2026-11-08): the sidebar's tags, filled in by the next commit.
import { useId, type ReactElement } from 'react';
import { SIDEBAR_HEADING } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';

export interface TagsSectionProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The tag ids the library is filtered by (the hash's `tags`); empty when none. */
  readonly current: readonly string[];
  readonly onSelect: (id: string) => void;
  readonly onClear: () => void;
}

export function TagsSection(props: TagsSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} aria-busy={props.views === null}>
      <h2 id={headingId} className={SIDEBAR_HEADING}>
        {t('tags.sidebar.title')}
      </h2>
    </section>
  );
}
