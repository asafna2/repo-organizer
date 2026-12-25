// D59 (try-out 2026-11-12, the user's choice): the folders and tags of a repository in the
// library, shown at once in the head of its page's panel. One component behind one switch, so
// they can go back behind the click: with SHOW_SUMMARY_INLINE false the details show this same
// summary instead of the head (and, D60, there is no note row). The row is cut, never wrapped (the
// head keeps its fixed height). Security review R5-M1: the answer carries only what is drawn, at
// most SUMMARY_ITEMS_MAX folders and tags, folders first, and "+N" counts the rest without naming
// them. D60 (2026-11-13): the head no longer says "Has a note"; the note has its own row under the
// head (RepoNoteRow.tsx). D63: an own fork's tags from its original come after its own items,
// dashed, in the places those leave (library-state.ts), and "+N" counts the rest too.
import type { ReactElement } from 'react';
import { tagTone } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import type { LibrarySummary, SummaryItem } from '@/shared/messaging/protocol-inject';
import { FolderIcon } from '@/shared/ui/icons';
import { OriginalTagChips } from './OriginalTagChips';
import { MoreCount } from './SummaryParts';

/**
 * Whether the folders and tags show in the head at once, and the note row under it; false shows
 * the folders and tags in the details. Typed `boolean`, not `true`, so its uses stay real
 * branches.
 */
export const SHOW_SUMMARY_INLINE: boolean = true;

function ItemView({ item }: { readonly item: SummaryItem }): ReactElement {
  const { t } = useT();
  if (item.kind === 'tag') {
    return (
      <span className="ro-tag" data-tone={tagTone(item)}>
        <bdi>{item.name}</bdi>
      </span>
    );
  }
  return (
    <span className="ro-chip ro-folder">
      <FolderIcon className="ro-icon" />
      <span className="ro-sr">{t('inject.summary.folder')} </span>
      <bdi>{item.name}</bdi>
    </span>
  );
}

/** Code review M4: "+N" last and whole; only the names before it may be cut at its end. */
export function RepoHeadSummary({ summary }: { readonly summary: LibrarySummary }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-summary" role="group" aria-label={t('inject.summary.label')}>
      <span className="ro-summary-items">
        {summary.items.map((item) => (
          <ItemView key={`${item.kind}:${item.id}`} item={item} />
        ))}
        {summary.inherited === undefined ? null : (
          <OriginalTagChips inherited={summary.inherited} />
        )}
      </span>
      {summary.moreCount === 0 ? null : (
        <MoreCount count={summary.moreCount} labelKey="inject.summary.moreLabel" />
      )}
    </span>
  );
}
