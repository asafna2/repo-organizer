// D65 (2026-12-30): once "Save in extension" worked, the details open with the tag field ready.
// The field takes the focus only when the focus is lost, or still on another element of the same
// piece (the person's own flow there); never from the page, where the person went meanwhile. The
// panel lives in a closed shadow root, where the document's active element is the host.
import { afterEach, describe, expect, it } from 'vitest';
import { takeFocusInScope } from './use-focus-return';

interface Piece {
  readonly panel: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly field: HTMLInputElement;
}

function pieceIn(parent: Node & ParentNode): Piece {
  const panel = document.createElement('section');
  panel.classList.add('ro-panel');
  const toggle = document.createElement('button');
  const field = document.createElement('input');
  panel.append(toggle, field);
  parent.append(panel);
  return { panel, toggle, field };
}

function pageInput(): HTMLInputElement {
  const input = document.createElement('input');
  document.body.append(input);
  return input;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('takeFocusInScope', () => {
  it('takes a lost focus', () => {
    const { field } = pieceIn(document.body);

    takeFocusInScope(field, '.ro-panel');

    expect(document.activeElement).toBe(field);
  });

  it('takes the focus from another element of the same piece', () => {
    const { toggle, field } = pieceIn(document.body);
    toggle.focus();

    takeFocusInScope(field, '.ro-panel');

    expect(document.activeElement).toBe(field);
  });

  it('leaves the focus where the person went on the page', () => {
    const { field } = pieceIn(document.body);
    const search = pageInput();
    search.focus();

    takeFocusInScope(field, '.ro-panel');

    expect(document.activeElement).toBe(search);
  });

  it('does nothing without an element', () => {
    const search = pageInput();
    search.focus();

    takeFocusInScope(null, '.ro-panel');

    expect(document.activeElement).toBe(search);
  });

  it('takes the focus from the same piece inside a closed shadow root, never from the page', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'closed' });
    const { toggle, field } = pieceIn(root);
    toggle.focus();
    expect(document.activeElement).toBe(host);

    takeFocusInScope(field, '.ro-panel');
    expect(root.activeElement).toBe(field);

    const search = pageInput();
    search.focus();
    takeFocusInScope(field, '.ro-panel');
    expect(document.activeElement).toBe(search);
    expect(root.activeElement).toBeNull();
  });
});
