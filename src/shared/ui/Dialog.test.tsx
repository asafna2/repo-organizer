import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { Dialog } from './Dialog';

// A modal dialog without the native <dialog> (jsdom has no showModal, and the page needs the same
// behavior everywhere): it is named by its title, takes the focus when it opens, keeps Tab inside,
// closes on Escape without letting the key reach the page, and gives the focus back.

function Harness({ onClose }: { readonly onClose: () => void }) {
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
            onClose();
            setOpen(false);
          }}
        >
          <button type="button">first</button>
          <button type="button">last</button>
        </Dialog>
      ) : null}
    </>
  );
}

describe('Dialog', () => {
  it('is a named modal dialog that takes the focus and keeps Tab inside', () => {
    renderIn('en', <Harness onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'open' }));
    const dialog = screen.getByRole('dialog', { name: 'Move Papers' });

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'first' }));
    screen.getByRole('button', { name: 'last' }).focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'first' }));
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'last' }));
  });

  it('closes on Escape, keeps the key from the page, and gives the focus back', () => {
    const onClose = vi.fn();
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    renderIn('en', <Harness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'open' });
    opener.focus();
    fireEvent.click(opener);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    document.removeEventListener('keydown', outside);
  });
});
