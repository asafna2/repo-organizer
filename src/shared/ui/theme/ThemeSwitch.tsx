import type { ReactElement } from 'react';
import type { ThemeSetting } from './theme';

export interface ThemeSwitchProps {
  readonly value: ThemeSetting;
  readonly onChange: (next: ThemeSetting) => void;
}

export function ThemeSwitch(props: ThemeSwitchProps): ReactElement {
  throw new Error(`not implemented: ${props.value}`);
}
