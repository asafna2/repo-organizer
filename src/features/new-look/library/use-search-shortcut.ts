// D64: Ctrl K (Cmd K on a Mac) focuses the new look's search, whatever the keyboard's language:
// the key's position (KeyK) counts as well as its letter, so a Hebrew layout works too. Review AB:
// while the details are a modal the search is inert, so the modal closes first, and the search
// takes the focus once the library is out of inert (use-narrow-window.ts).
import { useEffect, type RefObject } from 'react';

export function isSearchShortcut(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    (event.code === 'KeyK' || event.key.toLowerCase() === 'k')
  );
}

/** Closes the modal, then calls `focus`. */
export type CloseModalThen = (focus: () => void) => void;

export function useSearchShortcut(
  input: RefObject<HTMLInputElement | null>,
  closeModal: CloseModalThen | null = null,
): void {
  useEffect(() => {
    const focusSearch = (): void => {
      input.current?.focus();
      input.current?.select();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (!isSearchShortcut(event)) {
        return;
      }
      event.preventDefault();
      if (closeModal === null) {
        focusSearch();
      } else {
        closeModal(focusSearch);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [input, closeModal]);
}
