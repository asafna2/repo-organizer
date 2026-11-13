// D60 (2026-11-13, the user's choice B+D after the mockups; the user: "if there is a note and a
// link I want to see them, so I understand in a second what the repository does"): the second row
// of the closed panel of a repository in the library that has a note or links. One line of a
// fixed 30px under the head, starting under the brand, cut and never wrapped (inject-styles.ts):
// the note's first non-empty line, of which at most 160 characters reach the page (the rest of
// what came stays in memory), in its own direction; then up to three link chips by title, never
// with a host or a title attribute (hosts reach the page only in the open card), and "+N". A chip
// opens its link from the background (links/open opens the stored URL in a new tab, the page never
// holds it) on a trusted click on a host in sight (security review R5-L1); a refusal or a failure
// speaks in the panel's status line. The note opens the card (use-note-card.ts, RepoNoteCard.tsx),
// which is drawn beside the row, never in it: the row clips what overflows it. The row stays while
// the details are open, so the page does not jump twice. Its data comes with annotations/state,
// in the bucket of names (D60): past it the summary is null and there is no row.
import { useId, useRef, type ReactElement, type RefObject } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { LibrarySummary, SummaryLink } from '@/shared/messaging/protocol-inject';
import { firstLine, textStart } from '@/shared/text/text-start';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { LinkIcon } from '@/shared/ui/icons';
import { NoteIcon } from './inject-icons';
import { linkLabel, useSeenLinkOpen, type OpenLink } from './link-open';
import { RepoNoteCard } from './RepoNoteCard';
import { useNoteCard, type NoteCard } from './use-note-card';

/** The most characters of the note's first line that the row puts into the page. */
export const NOTE_LINE_MAX = 160;

export interface RepoNoteRowProps {
  readonly fullName: string;
  readonly summary: LibrarySummary;
  /** The details are open: the card stays closed, and their opening closes it. */
  readonly detailsOpen: boolean;
  /** The panel's status line: why a click was refused, or why a link did not open. */
  readonly onError: (error: MessageKey | null) => void;
}

/** Whether a summary has a note row to draw: a note, or at least one link. */
export function hasNoteRow(summary: LibrarySummary | null): summary is LibrarySummary {
  return summary !== null && (summary.noteStart !== null || summary.links.length > 0);
}

interface NoteButtonProps {
  readonly text: string;
  readonly card: NoteCard;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  /** The id of the card, for aria-controls while it is open. */
  readonly cardId: string;
  /** The details are open: the note opens nothing (code review L7). */
  readonly blocked: boolean;
}

/** Code review L6: the first line, cut at 160 characters into 159 and a mark for an ellipsis. */
function lineOf(text: string): { readonly line: string; readonly cut: boolean } {
  const first = firstLine(text);
  const cut = first.length > NOTE_LINE_MAX;
  return { line: cut ? textStart(first, NOTE_LINE_MAX - 1) : first, cut };
}

function NoteButton({ text, card, buttonRef, cardId, blocked }: NoteButtonProps) {
  const { t } = useT();
  const { line, cut } = lineOf(text);
  const lineDir = useTextDirection(line);
  const open = card.place !== null;
  return (
    <button
      ref={buttonRef}
      type="button"
      className="ro-note-open"
      aria-expanded={open}
      aria-controls={open ? cardId : undefined}
      aria-disabled={blocked ? true : undefined}
      onClick={card.toggle}
      onPointerEnter={card.enterNote}
      onPointerMove={card.moveOnNote}
      onPointerLeave={card.leave}
    >
      <NoteIcon />
      <span className="ro-sr">{t('inject.badge.note')} </span>
      <bdi dir={lineDir} data-cut={cut ? '' : undefined}>
        {line}
      </bdi>
    </button>
  );
}

function LinkChip({ link, onOpen }: { readonly link: SummaryLink; readonly onOpen: OpenLink }) {
  const { t } = useT();
  const title = linkLabel(link);
  return (
    <button
      type="button"
      className="ro-note-link"
      aria-label={t('inject.links.open', { title })}
      onClick={(event) => void onOpen(event, link)}
    >
      <LinkIcon className="ro-icon" />
      <bdi dir="auto">{title}</bdi>
    </button>
  );
}

/** "+N": how many links the row does not draw, never which. */
function LinksMore({ count }: { readonly count: number }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-more ro-links-more">
      <span aria-hidden="true">{t('inject.summary.more', { count })}</span>
      <span className="ro-sr">{t('inject.noteRow.moreLinks', { count })}</span>
    </span>
  );
}

function RowLinks({ summary, onOpen }: { readonly summary: LibrarySummary; onOpen: OpenLink }) {
  const more = summary.linkCount - summary.links.length;
  return (
    <span className="ro-note-links">
      {summary.links.map((link) => (
        <LinkChip key={link.id} link={link} onOpen={onOpen} />
      ))}
      {more > 0 ? <LinksMore count={more} /> : null}
    </span>
  );
}

export function RepoNoteRow({
  fullName,
  summary,
  detailsOpen,
  onError,
}: RepoNoteRowProps): ReactElement {
  const { t } = useT();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const cardId = useId();
  const card = useNoteCard({ buttonRef, cardRef }, detailsOpen, onError);
  const openLink = useSeenLinkOpen(fullName, onError);
  return (
    <>
      <div className="ro-note-row" role="group" aria-label={t('inject.noteRow.label')}>
        {summary.noteStart === null ? null : (
          <NoteButton
            text={summary.noteStart}
            card={card}
            buttonRef={buttonRef}
            cardId={cardId}
            blocked={detailsOpen}
          />
        )}
        {summary.links.length === 0 ? null : <RowLinks summary={summary} onOpen={openLink} />}
      </div>
      {card.place === null || summary.noteStart === null ? null : (
        <RepoNoteCard
          id={cardId}
          fullName={fullName}
          place={card.place}
          summary={summary}
          cardRef={cardRef}
          noteRef={buttonRef}
          onPointerEnter={card.enterCard}
          onPointerLeave={card.leave}
          onNoLayer={card.inPanel}
        />
      )}
    </>
  );
}
