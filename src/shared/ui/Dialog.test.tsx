import { createEvent, fireEvent, screen } from '@testing-library/react';
import { useRef, useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { Dialog } from './Dialog';

// A modal dialog without the native <dialog> (jsdom has no showModal, and the page needs the same
// behavior everywhere): it is named by its title, takes the focus when it opens, keeps Tab inside,
// closes on Escape without letting the key reach the page, and gives the focus back. Phase 4
// review M2: a radio group is one Tab stop, the focus never stays outside while it is open, a
// press on the backdrop keeps the focus inside, and Escape works wherever the focus is. Review
// M3: a confirmation can be an alert dialog with a description and a chosen first control.

function Harness(props: { readonly onClose: () => void; readonly children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      {open ? (
        <Dialog
          title="Move Papers"
          onClose={() => {
            props.onClose();
            setOpen(false);
          }}
        >
          {props.children ?? (
            <>
              <button type="button">first</button>
              <button type="button">last</button>
            </>
          )}
        </Dialog>
      ) : null}
    </>
  );
}

function openDialog(children?: ReactNode, onClose = vi.fn()) {
  renderIn('en', <Harness onClose={onClose}>{children}</Harness>);
  const opener = screen.getByRole('button', { name: 'open' });
  opener.focus();
  fireEvent.click(opener);
  return { opener, dialog: screen.getByRole('dialog', { name: 'Move Papers' }), onClose };
}

const RADIOS = (
  <>
    <fieldset>
      {['top', 'archive', 'papers'].map((place) => (
        <label key={place}>
          <input type="radio" name="place" defaultChecked={place === 'archive'} />
          {place}
        </label>
      ))}
    </fieldset>
    <button type="button">move</button>
  </>
);

describe('Dialog', () => {
  it('is a named modal dialog that takes the focus and keeps Tab inside', () => {
    const { dialog } = openDialog();

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'first' }));
    screen.getByRole('button', { name: 'last' }).focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'first' }));
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'last' }));
  });

  it('closes on Escape, keeps the key from the page, and gives the focus back', () => {
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    const { opener, onClose } = openDialog();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    document.removeEventListener('keydown', outside);
  });

  it('treats a radio group as one Tab stop, so Shift+Tab from it wraps to the last control', () => {
    const { dialog } = openDialog(RADIOS);
    const checked = screen.getByRole('radio', { name: 'archive' });

    expect(document.activeElement).toBe(checked);
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'move' }));
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(checked);
  });

  it('brings the focus back inside when it lands outside the dialog', () => {
    const { opener, dialog } = openDialog();

    opener.focus();

    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('keeps the focus inside on a press on the backdrop, and closes on Escape from the page', () => {
    const { dialog, onClose } = openDialog();
    const backdrop = dialog.parentElement ?? document.body;
    const onBackdrop = createEvent.mouseDown(backdrop);
    const inside = createEvent.mouseDown(screen.getByRole('button', { name: 'last' }));

    fireEvent(backdrop, onBackdrop);
    fireEvent(screen.getByRole('button', { name: 'last' }), inside);
    expect(onBackdrop.defaultPrevented).toBe(true);
    expect(inside.defaultPrevented).toBe(false);

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

function Confirm() {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      title="Delete Research?"
      description="Its subfolders move up one level."
      role="alertdialog"
      initialFocus={cancel}
      onClose={vi.fn()}
    >
      <button type="button">delete</button>
      <button ref={cancel} type="button">
        cancel
      </button>
    </Dialog>
  );
}

describe('Dialog as a confirmation (review M3)', () => {
  it('is an alert dialog described by its text, with the chosen control focused first', () => {
    renderIn('en', <Confirm />);

    const dialog = screen.getByRole('alertdialog', {
      name: 'Delete Research?',
      description: 'Its subfolders move up one level.',
    });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'cancel' }));
  });
});
