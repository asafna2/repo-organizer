import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { THEME_SETTINGS, type ThemeSetting } from './theme';

export interface ThemeSwitchProps {
  readonly value: ThemeSetting;
  readonly onChange: (next: ThemeSetting) => void;
}

const LABELS: Readonly<Record<ThemeSetting, MessageKey>> = {
  light: 'theme.light',
  dark: 'theme.dark',
  system: 'theme.system',
};

/**
 * Light, dark or system (D51) as a native radio group, so arrow keys move between the options.
 * The chosen option is inverted, not highlighted: the highlight is kept for three states (D50).
 */
export function ThemeSwitch({ value, onChange }: ThemeSwitchProps): ReactElement {
  const { t } = useT();
  const name = useId();

  return (
    <fieldset className="flex border-2 border-frame">
      <legend className="sr-only">{t('theme.legend')}</legend>
      {THEME_SETTINGS.map((setting) => (
        <label
          key={setting}
          className="flex min-h-10 cursor-pointer items-center px-3 text-sm font-bold not-last:border-e-2 not-last:border-frame has-checked:bg-inv has-checked:text-inv has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-frame"
        >
          <input
            type="radio"
            name={name}
            value={setting}
            checked={value === setting}
            onChange={() => {
              onChange(setting);
            }}
            className="sr-only"
          />
          {t(LABELS[setting])}
        </label>
      ))}
    </fieldset>
  );
}
