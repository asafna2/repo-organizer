import { useId, type ReactElement, type ReactNode } from 'react';

export interface IndexCardProps {
  /** The mono identifier, for example a repository name. Always shown left to right. */
  readonly identifier: string;
  /** An optional mono line above the identifier, for example `owner/`. */
  readonly identifierPrefix?: string;
  /**
   * Part of the bulk selection (FR-10, P6). The strip and, in the dark theme, the frame take the
   * highlight (D50); assistive technology learns it from the checkbox in the strip.
   */
  readonly selected?: boolean;
  /**
   * The card open in the details pane: `aria-current="true"`. It has no highlight of its own,
   * since the highlight belongs to the selected, active and due-today states only (D50).
   */
  readonly current?: boolean;
  /**
   * Try-out 2026-11-12: the card open in the details pane, shown in the active state (D50): the
   * strip takes the highlight (a selected strip keeps the selected one, the same paint) and the
   * frame is twice as thick, a cue that is not a color. It sets no aria-current: in the grid the
   * button over the card carries it (review M3).
   */
  readonly active?: boolean;
  /** The top strip: a folder call number, badges, a checkbox. */
  readonly strip?: ReactNode;
  /** The bottom row: a follow-up date, links, when the repo was starred. */
  readonly footer?: ReactNode;
  /** The body under the identifier: description, tag stickers, a note. */
  readonly children?: ReactNode;
  /** `li` inside a list, `article` on its own. */
  readonly as?: 'article' | 'li';
  readonly headingLevel?: 2 | 3 | 4;
}

const HEADINGS = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

/** The identifier, left to right; in a right-to-left page its end (right) is the page's start. */
function Identifier(props: { readonly prefix: string | undefined; readonly name: string }) {
  return (
    <bdi dir="ltr" className="block font-mono leading-tight [overflow-wrap:anywhere] rtl:text-end">
      {props.prefix === undefined ? null : (
        <span className="block text-[12.5px] text-ink2">{props.prefix}</span>
      )}
      <span className="block text-[17px] font-bold">{props.name}</span>
    </bdi>
  );
}

/**
 * The Catalog index card (D50, D52): square corners, a frame border, a fixed height for the
 * virtual grid, a top strip, a mono identifier and a bottom row. The selected and active looks
 * live in states.css, keyed by data-selected, data-state and data-hl.
 */
export function IndexCard({
  identifier,
  identifierPrefix,
  selected = false,
  current = false,
  active = false,
  strip,
  footer,
  children,
  as: Root = 'article',
  headingLevel = 3,
}: IndexCardProps): ReactElement {
  const headingId = useId();
  const Heading = HEADINGS[headingLevel];
  // Code review L8: the active frame doubles outside the border, so the fixed card keeps its room.
  const frame = active
    ? 'border-[1.5px] border-frame outline-[1.5px] outline-frame'
    : 'border-[1.5px] border-card-border';

  return (
    <Root
      aria-labelledby={headingId}
      aria-current={current ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-state={active ? 'active' : undefined}
      data-hl="selected-frame"
      className={`flex h-[292px] min-w-0 flex-col ${frame} bg-card text-ink`}
    >
      <div
        data-hl={active && !selected ? 'active' : 'selected'}
        className="flex min-h-11 items-center gap-2 border-b border-line px-3 text-[13.5px]"
      >
        {strip}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-3">
        <Heading id={headingId} className="text-start font-normal">
          <Identifier prefix={identifierPrefix} name={identifier} />
        </Heading>
        {children}
      </div>
      {footer === undefined ? null : (
        <div className="flex min-h-11 items-center gap-3 overflow-hidden border-t border-line px-3.5 text-[13px]">
          {footer}
        </div>
      )}
    </Root>
  );
}
