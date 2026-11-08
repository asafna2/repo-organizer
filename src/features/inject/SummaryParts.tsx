// The parts of a repository's summary in the quiet variant (T7.08, T7.15, D53, GitHubInject #2):
// its tags as small stickers, the beginning of its note, the number of its links (never which,
// T7.15), the next follow-up date, when it was starred (which GitHub does not show), and the saved
// mark (FR-19). The badges of both tabs and the panel of a repository page share them.
import type { ReactElement } from 'react';
import { describeDue } from '@/features/follow-ups/due-label';
import { tagTone } from '@/features/tags/TagBadge';
import type { AnnotationSummary, TagChip } from '@/shared/messaging/protocol-inject';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { BookmarkIcon, ClockIcon, InboxIcon, LinkIcon } from '@/shared/ui/icons';
import { useInjectServices } from './inject-services';

export function TagChips({ tags }: { readonly tags: readonly TagChip[] }): ReactElement {
  const { t } = useT();
  if (tags.length === 0) {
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
    </>
  );
}

export function NotePreview({ text }: { readonly text: string }): ReactElement {
  const { t } = useT();
  const textDir = useTextDirection(text);
  return (
    <span className="ro-note">
      <span className="ro-sr">{t('inject.badge.note')} </span>
      <bdi dir={textDir}>{text}</bdi>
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
      <TagChips tags={summary.tags} />
      {summary.notePreview === null ? null : <NotePreview text={summary.notePreview} />}
      {summary.linkCount > 0 ? <LinkCount count={summary.linkCount} /> : null}
      {summary.dueAt === null ? null : <DueMark dueAt={summary.dueAt} />}
      {summary.sources.saved ? <SavedMark /> : null}
      {summary.starredAt === null ? null : <StarredDate starredAt={summary.starredAt} />}
    </>
  );
}
