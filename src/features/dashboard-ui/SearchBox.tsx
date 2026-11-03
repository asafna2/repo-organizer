import type { ReactElement } from 'react';

export interface SearchBoxProps {
  readonly value: string;
  readonly onChange: (text: string) => void;
}

export function SearchBox(props: SearchBoxProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
