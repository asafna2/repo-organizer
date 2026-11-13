// D59 (try-out 2026-11-12, the user's choice): the folders and tags of a repository in the
// library, shown at once in the head of its page's panel, and whether it has a note (never the
// note: it waits for "Show details", D56). One component behind one switch, so they can go back
// behind the click: with SHOW_SUMMARY_INLINE false the details show this same summary instead of
// the head. The row is cut, never wrapped (the head keeps its fixed height). Security review
// R5-M1: the answer carries only what is drawn, at most SUMMARY_ITEMS_MAX folders and tags,
// folders first, and "+N" counts the rest without naming them.
import type { ReactElement } from 'react';
import { tagTone } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import type { LibrarySummary, SummaryItem } from '@/shared/messaging/protocol-inject';
import { FolderIcon } from '@/shared/ui/icons';
import { NoteIcon } from './inject-icons';

/**
 * Whether the folders and tags show in the head at once; false shows them in the details. Typed
 * `boolean`, not `true`, so both of its uses stay real branches.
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

/** "+N": how many folders and tags the head does not draw, never which (R5-M1). */
function More({ count }: { readonly count: number }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-more">
      <span aria-hidden="true">{t('inject.summary.more', { count })}</span>
      <span className="ro-sr">{t('inject.summary.moreLabel', { count })}</span>
    </span>
  );
}

/**
 * Code review M4: the note flag first and "+N" last, both whole; only the names between them may
 * be cut at the end of their own row, so the one sign that a note exists is never the first loss.
 */
export function RepoHeadSummary({ summary }: { readonly summary: LibrarySummary }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-summary" role="group" aria-label={t('inject.summary.label')}>
      {summary.noteStart === null ? null : (
        <span className="ro-chip ro-note-flag">
          <NoteIcon />
          {t('inject.summary.hasNote')}
        </span>
      )}
      <span className="ro-summary-items">
        {summary.items.map((item) => (
          <ItemView key={`${item.kind}:${item.id}`} item={item} />
        ))}
      </span>
      {summary.moreCount === 0 ? null : <More count={summary.moreCount} />}
    </span>
  );
}
