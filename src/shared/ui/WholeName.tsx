// D63, the coordinator's look at the Hebrew details (2026-12-25): a left-to-right repository name
// split across the lines of a right-to-left sentence, at the hyphen of "example-org", is very hard
// to read. A name inside a sentence is one isolated box (`dir="ltr"`, inline-block) that never
// splits across the sentence's lines: it wraps inside itself only when it is longer than a whole
// line (max-width 100%, overflow-wrap anywhere), and sits on the sentence's baseline. The panel on
// github.com draws the same box with `.ro-name` (inject-styles.ts).
import type { ReactElement } from 'react';

/** The classes of the box. */
export const WHOLE_NAME = 'inline-block max-w-full align-baseline [overflow-wrap:anywhere]';

export interface WholeNameProps {
  readonly name: string;
  /** More classes, such as the font of the name. */
  readonly className?: string;
  readonly id?: string;
}

export function WholeName({ name, className, id }: WholeNameProps): ReactElement {
  return (
    <bdi
      id={id}
      dir="ltr"
      className={className === undefined ? WHOLE_NAME : `${WHOLE_NAME} ${className}`}
    >
      {name}
    </bdi>
  );
}
