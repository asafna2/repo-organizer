import type { ReactElement, ReactNode } from 'react';

export interface IndexCardProps {
  /** The mono identifier, for example a repository name. Always shown left to right. */
  readonly identifier: string;
  /** An optional mono line above the identifier, for example `owner/`. */
  readonly identifierPrefix?: string;
  /** Selected state (D50): the strip and, in the dark theme, the frame take the highlight. */
  readonly selected?: boolean;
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

export function IndexCard(props: IndexCardProps): ReactElement {
  throw new Error(`not implemented: ${props.identifier}`);
}
