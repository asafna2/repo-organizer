// D64 (S16): the menu of the sidebar's brand row: the theme and the language as two rows of
// choices, the way to the settings, and the switch back to the original look, which says that the
// data stays. A menu button opens it (aria-haspopup, aria-expanded); the arrow keys, Home and End
// move between its items, Escape closes it and gives the focus back to the button, and so does a
// choice of the settings; Tab or a press outside closes it.
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { LOCALES, type Locale } from '@/shared/i18n/locale';
import { useT } from '@/shared/i18n/use-t';
import type { Look } from '@/shared/ui/look/look';
import { LookSwitch } from '@/shared/ui/look/LookSwitch';
import type { ThemeSetting } from '@/shared/ui/theme/theme';
import { Icon, type IconName } from './icons';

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

/** The theme choices in the design's order (S16). */
const MENU_THEMES: readonly ThemeSetting[] = ['system', 'dark', 'light'];

const THEME_TEXT: Readonly<Record<ThemeSetting, MessageKey>> = {
  dark: 'theme.dark',
  light: 'theme.light',
  system: 'theme.system',
};

const ITEMS = '[role="menuitem"], [role="menuitemradio"]';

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

/** Moves the focus between the menu's items with the arrow keys, Home and End. */
function moveFocus(menu: HTMLElement, key: string): boolean {
  const items = Array.from(menu.querySelectorAll<HTMLElement>(ITEMS));
  const index = items.findIndex((item) => item === document.activeElement);
  const last = items.length - 1;
  const steps: Readonly<Record<string, number>> = {
    ArrowDown: index >= last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  };
  if (!Object.hasOwn(steps, key)) {
    return false;
  }
  items[steps[key] ?? 0]?.focus();
  return true;
}

function useOutsideClose(
  open: boolean,
  inside: () => readonly (Element | null)[],
  close: () => void,
) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node) || !inside().some((part) => part?.contains(target) === true)) {
        close();
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, inside, close]);
}

/** The menu's state: open or closed, its focus on opening, and its keys. */
function useLookMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const inside = useCallback(() => [button.current, menu.current] as const, []);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  useOutsideClose(open, inside, close);
  useEffect(() => {
    if (open) {
      const items = menu.current?.querySelectorAll<HTMLElement>(ITEMS);
      const checked = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]');
      (checked ?? items?.[0])?.focus();
    }
  }, [open]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (menu.current !== null && moveFocus(menu.current, event.key)) {
      event.preventDefault();
    }
  };
  return { open, setOpen, close, button, menu, onKeyDown };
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
        options={MENU_THEMES.map((value) => ({ value, text: t(THEME_TEXT[value]) }))}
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
  const { open, setOpen, close, button, menu, onKeyDown } = useLookMenu();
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
