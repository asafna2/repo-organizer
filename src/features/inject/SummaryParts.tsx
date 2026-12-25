// The parts of a repository's summary in the quiet variant (T7.08, T7.15, D53, GitHubInject #2):
// its tags as small stickers, the beginning of its note, the number of its links (never which,
// T7.15), the next follow-up date, when it was starred (which GitHub does not show), and the saved
// mark (FR-19). The badges of both tabs and the panel of a repository page share them. D63: an own
// fork's tags from its original follow its own, dashed; a fork with them is not "No tags yet".
import type { ReactElement } from 'react';
import { describeDue } from '@/features/follow-ups/due-label';
import { tagTone } from '@/features/tags/TagBadge';
import type { AnnotationSummary, InheritedTags, TagChip } from '@/shared/messaging/protocol-inject';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { BookmarkIcon, ClockIcon, InboxIcon, LinkIcon } from '@/shared/ui/icons';
import { useInjectServices } from './inject-services';
import { OriginalTagChips } from './OriginalTagChips';

export interface TagChipsProps {
  readonly tags: readonly TagChip[];
  /** D63: an own fork's tags from its original. */
  readonly inherited?: InheritedTags | undefined;
}

export function TagChips({ tags, inherited }: TagChipsProps): ReactElement {
  const { t } = useT();
  if (tags.length === 0 && inherited === undefined) {
    return (
      <span className="ro-chip">
        <InboxIcon className="ro-icon" />
        {t('inject.badge.untagged')}
      </span>
    );
  }
  return (
    <>
      {tags.map((tag) => (
        <span key={tag.id} className="ro-tag" data-tone={tagTone(tag)}>
          <bdi>{tag.name}</bdi>
        </span>
      ))}
      {inherited === undefined ? null : <OriginalTagChips inherited={inherited} />}
    </>
  );
}

/**
 * "Note:" for a screen reader, then the text in its own direction; D60: `cut` marks a line the
 * note row cut, after which the stylesheet draws an ellipsis.
 */
export function NoteText({
  text,
  cut = false,
}: {
  readonly text: string;
  readonly cut?: boolean;
}): ReactElement {
  const { t } = useT();
  const textDir = useTextDirection(text);
  return (
    <>
      <span className="ro-sr">{t('inject.badge.note')} </span>
      <bdi dir={textDir} data-cut={cut ? '' : undefined}>
        {text}
      </bdi>
    </>
  );
}

export function NotePreview({ text }: { readonly text: string }): ReactElement {
  return (
    <span className="ro-note">
      <NoteText text={text} />
    </span>
  );
}

/** The screen reader's words for "+N": how many more folders and tags, or links. */
type MoreLabel = 'inject.summary.moreLabel' | 'inject.noteRow.moreLinks';

/** "+N": how many a row does not draw, never which (R5-M1), said whole to a screen reader. */
export function MoreCount({
  count,
  labelKey,
  className,
}: {
  readonly count: number;
  readonly labelKey: MoreLabel;
  readonly className?: string;
}): ReactElement {
  const { t } = useT();
  return (
    <span className={className === undefined ? 'ro-more' : `ro-more ${className}`}>
      <span aria-hidden="true">{t('inject.summary.more', { count })}</span>
      <span className="ro-sr">{t(labelKey, { count })}</span>
    </span>
  );
}

export function LinkCount({ count }: { readonly count: number }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-chip">
      <LinkIcon className="ro-icon" />
      {t('inject.badge.links', { count })}
    </span>
  );
}

export function DueMark({ dueAt }: { readonly dueAt: string }): ReactElement {
  const { t, locale } = useT();
  const { now, timeZone } = useInjectServices();
  const due = describeDue(Date.parse(dueAt), { now: now(), timeZone, t, locale });
  return (
    <span
      className="ro-due"
      data-state={due.state}
      data-due={due.state === 'today' ? 'today' : undefined}
    >
      <ClockIcon className="ro-icon" />
      <span aria-hidden="true">{due.text}</span>
      <span className="ro-sr">{t('followUps.chip', { when: due.text })}</span>
    </span>
  );
}

export function StarredDate({ starredAt }: { readonly starredAt: string }): ReactElement {
  const { t, locale } = useT();
  const { timeZone } = useInjectServices();
  const date = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(Date.parse(starredAt));
  return <span className="ro-muted ro-nowrap">{t('inject.badge.starred', { date })}</span>;
}

export function SavedMark(): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-chip">
      <BookmarkIcon className="ro-icon" />
      {t('inject.badge.saved')}
    </span>
  );
}

/** Every part a summary has, in the order of the design. */
export function SummaryParts({ summary }: { readonly summary: AnnotationSummary }): ReactElement {
  return (
    <>
      <TagChips tags={summary.tags} inherited={summary.inherited} />
      {summary.notePreview === null ? null : <NotePreview text={summary.notePreview} />}
      {summary.linkCount > 0 ? <LinkCount count={summary.linkCount} /> : null}
      {summary.dueAt === null ? null : <DueMark dueAt={summary.dueAt} />}
      {summary.sources.saved ? <SavedMark /> : null}
      {summary.starredAt === null ? null : <StarredDate starredAt={summary.starredAt} />}
    </>
  );
}
