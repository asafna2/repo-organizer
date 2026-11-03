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

/**
 * The Catalog index card (D50, D52): square corners, a frame border, a fixed height for the
 * virtual grid, a top strip, a mono identifier and a bottom row. The selected look lives in
 * states.css, keyed by data-selected and data-hl.
 */
export function IndexCard({
  identifier,
  identifierPrefix,
  selected = false,
  current = false,
  strip,
  footer,
  children,
  as: Root = 'article',
  headingLevel = 3,
}: IndexCardProps): ReactElement {
  const headingId = useId();
  const Heading = HEADINGS[headingLevel];

  return (
    <Root
      aria-labelledby={headingId}
      aria-current={current ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-hl="selected-frame"
      className="flex h-[292px] min-w-0 flex-col border-[1.5px] border-card-border bg-card text-ink"
    >
      <div
        data-hl="selected"
        className="flex min-h-11 items-center gap-2 border-b border-line px-3 text-[13.5px]"
      >
        {strip}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-3">
        <Heading id={headingId} className="text-start font-normal">
          {/* The identifier reads left to right but lines up with the page direction. */}
          <bdi
            dir="ltr"
            className="block font-mono leading-tight [overflow-wrap:anywhere] [text-align:match-parent]"
          >
            {identifierPrefix === undefined ? null : (
              <span className="block text-[12.5px] text-ink2">{identifierPrefix}</span>
            )}
            <span className="block text-[17px] font-bold">{identifier}</span>
          </bdi>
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
