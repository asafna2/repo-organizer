// A modal dialog in the Catalog style (D50), used by the folder actions (T4.17) and later by the
// bulk preview (P6). It is not the native <dialog>: jsdom has no showModal, and this keeps one
// behavior everywhere. The dialog is named by its title, takes the focus when it opens (its first
// control), keeps Tab and Shift+Tab inside, closes on Escape without the key reaching the page
// (the details pane would close too), and gives the focus back to what had it before.
import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';

export interface DialogProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(panel: HTMLElement | null): readonly HTMLElement[] {
  return [...(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
}

/** Moves the focus around the ends of the dialog, so Tab never leaves it. */
function trapTab(event: KeyboardEvent<HTMLElement>, panel: HTMLElement | null): void {
  const items = focusables(panel);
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

export function Dialog({ title, onClose, children }: DialogProps): ReactElement {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusables(panel.current)[0]?.focus();
    return () => {
      opener?.focus();
    };
  }, []);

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex max-h-[90svh] w-[min(560px,100%)] flex-col gap-4 overflow-y-auto border-2 border-frame bg-bg p-6 text-ink"
      >
        <h2 id={titleId} dir="auto" className="font-display text-[26px] leading-tight font-normal">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
