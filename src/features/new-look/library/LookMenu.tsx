// D64 (S16): the menu of the sidebar's brand row: the theme and the language as two rows of
// choices, the way to the settings and the history, and the switch back to the original look,
// which says that the data stays. Its keys and pointer are the new look's menus' (use-menu.ts).
import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { LOCALES, type Locale } from '@/shared/i18n/locale';
import { useT } from '@/shared/i18n/use-t';
import type { Look } from '@/shared/ui/look/look';
import { LookSwitch } from '@/shared/ui/look/LookSwitch';
import { THEME_SETTINGS, type ThemeSetting } from '@/shared/ui/theme/theme';
import { Icon, type IconName } from './icons';
import { useMenu } from './use-menu';

export interface LookMenuProps {
  readonly theme: ThemeSetting;
  readonly locale: Locale;
  readonly look: Look;
  readonly onThemeChange: (theme: ThemeSetting) => void;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onLookChange: (look: Look) => void;
  readonly onSettings: () => void;
  /** D64: the undo history, whose lasting link today's library shows over the grid. */
  readonly onHistory: () => void;
}

const THEME_TEXT: Readonly<Record<ThemeSetting, MessageKey>> = {
  dark: 'theme.dark',
  light: 'theme.light',
  system: 'theme.system',
};

function Choices<T extends string>(props: {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly text: string; readonly lang?: Locale }[];
  readonly value: T;
  readonly onPick: (value: T) => void;
}): ReactElement {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="rn-menu-row">
      <span id={labelId}>{props.label}</span>
      <span className="rn-menu-seg">
        {props.options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="menuitemradio"
            aria-checked={option.value === props.value}
            lang={option.lang}
            tabIndex={-1}
            onClick={() => {
              props.onPick(option.value);
            }}
          >
            {option.text}
          </button>
        ))}
      </span>
    </div>
  );
}

/** A menu item that leaves the menu for a page. */
function MenuLink(props: {
  readonly icon: IconName;
  readonly text: string;
  readonly onPick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={props.onPick}
      className="rn-menu-item"
    >
      <Icon name={props.icon} />
      <span>{props.text}</span>
    </button>
  );
}

/** The rows of choices, the settings, the history and the way back to the original look. */
function MenuItems(props: LookMenuProps & { readonly onClose: () => void }): ReactElement {
  const { t } = useT();
  return (
    <>
      <Choices
        label={t('theme.legend')}
        options={THEME_SETTINGS.map((value) => ({ value, text: t(THEME_TEXT[value]) }))}
        value={props.theme}
        onPick={props.onThemeChange}
      />
      <Choices
        label={t('settings.language')}
        options={LOCALES.map((value) => ({
          value,
          lang: value,
          text: t(value === 'he' ? 'settings.language.he' : 'settings.language.en'),
        }))}
        value={props.locale}
        onPick={props.onLocaleChange}
      />
      <div role="separator" className="rn-menu-sep" />
      <MenuLink
        icon="gear"
        text={t('header.settings')}
        onPick={() => {
          props.onClose();
          props.onSettings();
        }}
      />
      <MenuLink
        icon="history"
        text={t('bulk.undo.history')}
        onPick={() => {
          props.onClose();
          props.onHistory();
        }}
      />
      <div role="separator" className="rn-menu-sep" />
      <LookSwitch
        look={props.look}
        onChange={props.onLookChange}
        place="menu"
        role="menuitem"
        className="rn-menu-item rn-menu-back"
        icon={<Icon name="undo" />}
        detail={<small>{t('look.switch.keeps')}</small>}
      />
    </>
  );
}

export function LookMenu(props: LookMenuProps): ReactElement {
  const { t } = useT();
  const menuId = useId();
  const { open, setOpen, close, button, menu, onKeyDown } = useMenu();
  return (
    <div className="rn-menu-anchor">
      <button
        ref={button}
        type="button"
        data-look-focus="menu"
        aria-label={t('look.menu.label')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((was) => !was);
        }}
        className="rn-ib rn-ib-ghost"
      >
        <Icon name="sliders" />
      </button>
      {open ? (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={t('look.menu.label')}
          className="rn-menu"
          onKeyDown={onKeyDown}
        >
          <MenuItems {...props} onClose={close} />
        </div>
      ) : null}
    </div>
  );
}
