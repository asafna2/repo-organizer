// T8.09, SettingsActions.dc.html: "More actions" of the sync's status row, a menu button (WAI-ARIA
// menu button pattern). Enter, Space or the down arrow opens it on its first item, the up arrow on
// its last; inside, the arrows move with wrap, Home and End jump, Escape closes it and gives the
// focus back to the button, and Tab or a press outside closes it. Items: open the gist on GitHub
// (a link, only when the status names a gist page), restore from a backup, turn off, delete.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { MoreIcon } from '@/shared/ui/icons';

export interface GistMoreMenuProps {
  /** The gist's page on gist.github.com, or null. */
  readonly gistUrl: string | null;
  readonly onRestore: () => void;
  readonly onDisable: () => void;
  readonly onDelete: () => void;
  /** Another action is in flight: the menu waits (UI review M2). */
  readonly disabled?: boolean;
}

const ITEM =
  'flex min-h-11 w-full cursor-pointer items-center px-4 text-start text-ink no-underline hover:bg-soft focus-visible:bg-soft focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-frame';

function itemsOf(menu: HTMLElement | null): readonly HTMLElement[] {
  return [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
}

/** The item to focus after `key`, or null when the key is not a move. */
function moveTo(key: string, items: readonly HTMLElement[], at: number): HTMLElement | null {
  const last = items.length - 1;
  const index =
    key === 'ArrowDown'
      ? (at + 1) % items.length
      : key === 'ArrowUp'
        ? (at - 1 + items.length) % items.length
        : key === 'Home'
          ? 0
          : key === 'End'
            ? last
            : -1;
  return index < 0 ? null : (items[index] ?? null);
}

function useMenu() {
  const [open, setOpen] = useState<'first' | 'last' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open === null) {
      return undefined;
    }
    const items = itemsOf(menu.current);
    (open === 'first' ? items[0] : items.at(-1))?.focus();
    const onPointer = (event: PointerEvent | MouseEvent): void => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) {
        setOpen(null);
      }
    };
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);
  const close = (refocus: boolean) => {
    setOpen(null);
    if (refocus) {
      button.current?.focus();
    }
  };
  const onButtonKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      setOpen(event.key === 'ArrowUp' ? 'last' : 'first');
    }
  };
  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = itemsOf(menu.current);
    const target = moveTo(event.key, items, items.indexOf(document.activeElement as HTMLElement));
    if (target !== null) {
      event.preventDefault();
      target.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') {
      close(false);
    }
  };
  return { open, setOpen, button, menu, close, onButtonKey, onMenuKey };
}

function MenuItems(props: GistMoreMenuProps & { readonly onClose: () => void }): ReactElement {
  const { t } = useT();
  const actions: readonly (readonly [MessageKey, () => void])[] = [
    ['gistUi.menu.restore', props.onRestore],
    ['gistUi.menu.disable', props.onDisable],
    ['gistUi.menu.delete', props.onDelete],
  ];
  return (
    <>
      {props.gistUrl === null ? null : (
        <a
          role="menuitem"
          tabIndex={-1}
          href={props.gistUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={props.onClose}
          className={ITEM}
        >
          {t('gistUi.menu.open')}
        </a>
      )}
      {actions.map(([key, run]) => (
        <button
          key={key}
          role="menuitem"
          tabIndex={-1}
          type="button"
          onClick={() => {
            props.onClose();
            run();
          }}
          className={`${ITEM} ${key === 'gistUi.menu.delete' ? 'text-danger' : ''}`}
        >
          {t(key)}
        </button>
      ))}
    </>
  );
}

export function GistMoreMenu(props: GistMoreMenuProps): ReactElement {
  const { t } = useT();
  const menuId = useId();
  const { open, setOpen, button, menu, close, onButtonKey, onMenuKey } = useMenu();
  // Re-review N5: aria-disabled, not disabled. A disabled button loses the focus it holds (the
  // focus comes back here after "Turn off sync"), and a failure would leave it on the page.
  const waiting = props.disabled === true;
  return (
    <div className="relative">
      <button
        ref={button}
        aria-disabled={waiting ? true : undefined}
        type="button"
        aria-label={t('gistUi.more')}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        aria-controls={open === null ? undefined : menuId}
        onClick={() => {
          if (!waiting) {
            setOpen(open === null ? 'first' : null);
          }
        }}
        onKeyDown={(event) => {
          if (!waiting) {
            onButtonKey(event);
          }
        }}
        className={`inline-flex size-11 cursor-pointer items-center justify-center border-2 border-frame aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${open === null ? 'bg-bg text-ink' : 'bg-sticker-sky text-sticker-ink'}`}
      >
        <MoreIcon className="size-[18px]" />
      </button>
      {open === null ? null : (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={t('gistUi.more')}
          onKeyDown={onMenuKey}
          className="absolute end-0 top-full z-30 mt-1 flex min-w-64 flex-col border-2 border-frame bg-bg py-1 shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
        >
          <MenuItems
            {...props}
            onClose={() => {
              // UI review M5: back on the button first, so a dialog the item opens returns here.
              close(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
