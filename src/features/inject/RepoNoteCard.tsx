// D60 (2026-11-13, the user's choice B+D): the card of the note row. A "Note" label and the first
// 500 characters of the note with its line breaks, in its own direction; when the note goes on, an
// ellipsis and a line that says the rest is in "Show details"; then the links with their hosts
// (which reach the page only while the card is open, but for a link saved without a title of its
// own, whose title is its host) and "and N more". Only the parts it has something for. The row
// renders the card only while it is open, so its text enters the page after a trusted hover or
// click alone. Painting above GitHub: the panel's frame is a size container, so a later positioned
// element of the page could paint over a card placed in it; the card is therefore a manual popover
// in the top layer (never `auto`, which would close GitHub's own popovers), fixed under or over the
// note (note-card-place.ts). Security review L3: a later top-layer element (a dialog of GitHub,
// or a popover of the page) still paints over it, the occlusion residual of PRD 3.10, and the
// visibility gate measures the host, not the card. Where the browser has no Popover API, or
// refuses it, it is absolute inside the panel. Its links open like the row's chips
// (link-open.ts), named by the title and the host they show (code review L7); code review M1: the
// card covers the panel's status line, so a link of the card says in a status line of the card
// why it did not open.
import {
  useLayoutEffect,
  useState,
  type PointerEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { LibrarySummary, SummaryLink } from '@/shared/messaging/protocol-inject';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { LinkIcon } from '@/shared/ui/icons';
import { NoteIcon } from './inject-icons';
import { linkLabel, useSeenLinkOpen, type OpenLink } from './link-open';
import type { CardPlace } from './note-card-place';

export interface RepoNoteCardProps {
  /** For the note's aria-controls. */
  readonly id: string;
  readonly fullName: string;
  readonly place: CardPlace;
  readonly summary: LibrarySummary;
  readonly cardRef: RefObject<HTMLDivElement | null>;
  /** The note button, which gets back a focus that was inside the card as the card closes. */
  readonly noteRef: RefObject<HTMLButtonElement | null>;
  readonly onPointerEnter: (event: PointerEvent) => void;
  readonly onPointerLeave: (event: PointerEvent) => void;
  /** Code review L3: the top layer refused the card; it goes to the panel instead. */
  readonly onNoLayer: () => void;
}

/** Whether the focus is inside `element`, in its own document or shadow root. */
function holdsFocus(element: HTMLElement): boolean {
  const root = element.getRootNode();
  const active = root instanceof Document || root instanceof ShadowRoot ? root.activeElement : null;
  return active !== null && element.contains(active);
}

/**
 * Shows the card in the top layer while it is drawn there, or (code review L3) asks for the panel
 * when the browser refuses, so no card is hidden while the note says it is open. As the card
 * leaves (still in the page), a focus inside it goes back to the note without moving the page
 * (L5), and it leaves the top layer.
 */
function useCardLayer(
  ref: RefObject<HTMLElement | null>,
  noteRef: RefObject<HTMLElement | null>,
  layered: boolean,
  onNoLayer: () => void,
): void {
  useLayoutEffect(() => {
    const element = ref.current;
    const note = noteRef.current;
    if (element === null) {
      return undefined;
    }
    if (layered) {
      try {
        element.showPopover();
      } catch {
        onNoLayer();
      }
    }
    return () => {
      if (holdsFocus(element)) {
        note?.focus({ preventScroll: true });
      }
      try {
        if (layered) {
          element.hidePopover();
        }
      } catch {
        // Hidden already, never shown, or out of the document: nothing to hide.
      }
    };
  }, [ref, noteRef, layered, onNoLayer]);
}

function CardNote({ text, cut }: { readonly text: string; readonly cut: boolean }): ReactElement {
  const { t } = useT();
  const textDir = useTextDirection(text);
  return (
    <>
      <span className="ro-section-title">
        <NoteIcon />
        {t('inject.note.title')}
      </span>
      <p className="ro-note-text" dir={textDir} data-cut={cut ? '' : undefined}>
        {text}
      </p>
      {cut ? <p className="ro-muted ro-card-line">{t('inject.noteCard.cut')}</p> : null}
    </>
  );
}

function CardLink({ link, onOpen }: { readonly link: SummaryLink; readonly onOpen: OpenLink }) {
  const { t } = useT();
  const title = linkLabel(link);
  return (
    <li>
      <button
        type="button"
        className="ro-card-link"
        aria-label={t('inject.noteCard.open', { title, host: link.host })}
        onClick={(event) => void onOpen(event, link)}
      >
        <bdi dir="auto">{title}</bdi>
        <bdi dir="ltr" className="ro-muted">
          {link.host}
        </bdi>
      </button>
    </li>
  );
}

function CardLinks({ summary, onOpen }: { readonly summary: LibrarySummary; onOpen: OpenLink }) {
  const { t } = useT();
  const more = summary.linkCount - summary.links.length;
  return (
    <>
      <span className="ro-section-title">
        <LinkIcon className="ro-icon" />
        {t('inject.links.title')}
      </span>
      <ul className="ro-list">
        {summary.links.map((link) => (
          <CardLink key={link.id} link={link} onOpen={onOpen} />
        ))}
      </ul>
      {more > 0 ? (
        <p className="ro-muted ro-card-line">{t('inject.noteRow.moreLinks', { count: more })}</p>
      ) : null}
    </>
  );
}

export function RepoNoteCard(props: RepoNoteCardProps): ReactElement {
  const { t } = useT();
  const { place, summary, cardRef, noteRef } = props;
  const [error, setError] = useState<MessageKey | null>(null);
  const onOpen = useSeenLinkOpen(props.fullName, setError);
  const layered = place.layer === 'top';
  useCardLayer(cardRef, noteRef, layered, props.onNoLayer);
  const { noteStart, links } = summary;
  return (
    <div
      ref={cardRef}
      id={props.id}
      className="ro-note-card"
      popover={layered ? 'manual' : undefined}
      role="group"
      aria-label={t('inject.noteCard.label')}
      style={{
        ...(place.edge === 'top'
          ? { insetBlockStart: place.offset }
          : { insetBlockEnd: place.offset }),
        insetInlineStart: place.start,
        inlineSize: place.width > 0 ? place.width : undefined,
        maxBlockSize: place.maxHeight,
      }}
      onPointerEnter={props.onPointerEnter}
      onPointerLeave={props.onPointerLeave}
    >
      <div className="ro-note-card-body">
        {noteStart === null ? null : <CardNote text={noteStart} cut={summary.noteCut} />}
        {noteStart !== null && links.length > 0 ? (
          <div className="ro-card-sep" aria-hidden="true" />
        ) : null}
        {links.length === 0 ? null : <CardLinks summary={summary} onOpen={onOpen} />}
      </div>
      <p role="status" className="ro-card-status ro-error">
        {error === null ? null : t(error)}
      </p>
    </div>
  );
}
