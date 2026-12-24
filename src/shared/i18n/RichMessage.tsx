// A message whose {placeholders} hold elements rather than strings (D62): GitHub's own labels in
// mono bold inside a sentence, or a link in the middle of one. `text` is the message from t()
// with those placeholders still in it (t() leaves a name it was not given as it is), so plural
// forms and string parameters work as usual. A placeholder without an element stays as text.
import { Fragment, type ReactElement, type ReactNode } from 'react';

const SLOT = /^\{(\w+)\}$/u;

export interface RichMessageProps {
  readonly text: string;
  readonly slots: Readonly<Record<string, ReactNode>>;
}

export function RichMessage({ text, slots }: RichMessageProps): ReactElement {
  const parts = text.split(/(\{\w+\})/u);
  return (
    <>
      {parts.map((part, index) => {
        const name = SLOT.exec(part)?.[1];
        const filled = name !== undefined && Object.hasOwn(slots, name);
        // The parts never move, so their position is a stable key.
        return <Fragment key={index}>{filled ? slots[name] : part}</Fragment>;
      })}
    </>
  );
}
