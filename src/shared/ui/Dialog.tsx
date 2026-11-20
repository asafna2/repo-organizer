// A modal dialog in the Catalog style (D50), used by the folder actions (T4.17) and later by the
// bulk preview (P6). It is not the native <dialog>: jsdom has no showModal, and this keeps one
// behavior everywhere. The dialog is named by its title, takes the focus when it opens (its first
// control, or the one the caller names), keeps Tab and Shift+Tab inside, closes on Escape without
// the key reaching the page (the details pane would close too), and gives the focus back to what
// had it before. Phase 4 review M2: a radio group is one Tab stop (its checked radio), focus that
// lands outside while it is open comes back inside, a press on the backdrop never moves the focus
// to the page, and Escape closes it wherever the focus is. Review M3: a confirmation of something
// that cannot be undone is an `alertdialog`, described by its text.
import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';

export interface DialogProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  /** What the dialog is about, under the title; read with its name. */
  readonly description?: string;
  /** `alertdialog` asks to confirm something that cannot be undone. */
  readonly role?: 'dialog' | 'alertdialog';
  /** The control that takes the focus when the dialog opens; its first one by default. */
  readonly initialFocus?: RefObject<HTMLElement | null>;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isGroupedRadio(element: Element): element is HTMLInputElement {
  return element instanceof HTMLInputElement && element.type === 'radio' && element.name !== '';
}

/** The controls Tab stops at, in order: a radio group stops once, at its checked radio. */
function tabbables(panel: HTMLElement | null): readonly HTMLElement[] {
  const all = [...(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
  const groups = Map.groupBy(all.filter(isGroupedRadio), (radio) => radio.name);
  const stops: ReadonlySet<HTMLElement> = new Set(
    [...groups.values()].flatMap((group) => group.find((radio) => radio.checked) ?? group[0] ?? []),
  );
  return all.filter((element) => !isGroupedRadio(element) || stops.has(element));
}

/** Moves the focus around the ends of the dialog, so Tab never leaves it. */
function trapTab(event: KeyboardEvent<HTMLElement>, panel: HTMLElement | null): void {
  const items = tabbables(panel);
  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !panel?.contains(active))) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first?.focus();
  }
}

function isInside(panel: HTMLElement | null, target: EventTarget | null): boolean {
  return panel !== null && target instanceof Node && panel.contains(target);
}

/**
 * The focus while the dialog is open: in on open, back in when it lands outside, Escape from
 * outside the panel (the focus fell to the page), and back to the opener on close.
 */
function useModalFocus(
  panel: RefObject<HTMLDivElement | null>,
  initialFocus: RefObject<HTMLElement | null> | undefined,
  onClose: () => void,
): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (initialFocus?.current ?? tabbables(panel.current)[0] ?? panel.current)?.focus();
    const onFocusIn = (event: FocusEvent): void => {
      if (!isInside(panel.current, event.target)) {
        (tabbables(panel.current)[0] ?? panel.current)?.focus();
      }
    };
    // The capture phase, so no key reaches the page first; inside the panel, its own handler runs.
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape' && !isInside(panel.current, event.target)) {
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown, true);
      // An opener the page took away meanwhile keeps nothing: the page decides (Gist UI M5).
      if (opener?.isConnected === true) {
        opener.focus();
      }
    };
  }, [panel, initialFocus]);
}

/** A press on the backdrop itself would move the focus to the page: it does nothing. */
function keepFocus(event: MouseEvent<HTMLDivElement>): void {
  if (event.target === event.currentTarget) {
    event.preventDefault();
  }
}

export function Dialog(props: DialogProps): ReactElement {
  const { title, onClose, children, description } = props;
  const titleId = useId();
  const descriptionId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(panel, props.initialFocus, onClose);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Tab') {
      trapTab(event, panel.current);
    }
  };

  return (
    <div
      onMouseDown={keepFocus}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4"
    >
      <div
        ref={panel}
        role={props.role ?? 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description === undefined ? undefined : descriptionId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex max-h-[90svh] w-[min(560px,100%)] flex-col gap-4 overflow-y-auto border-2 border-frame bg-bg p-6 text-ink"
      >
        <h2 id={titleId} dir="auto" className="font-display text-[26px] leading-tight font-normal">
          {title}
        </h2>
        {description === undefined ? null : (
          <p id={descriptionId} className="text-ink2">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
