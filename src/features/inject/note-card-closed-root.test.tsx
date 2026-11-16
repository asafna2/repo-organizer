// Code review M3: what closes the note card, through the real mounter. The panel lives in a closed
// shadow root (mount.ts), so a listener on the document sees a press inside it retargeted to the
// host: the root's own listener judges those, the document's the presses outside the host. Key
// events stop at the shadow root (isolateKeys), so Escape is heard there and, while the focus is
// elsewhere, on the document. Code review L4: the document hears Escape as it comes down, so a
// handler of the page that stops it on its way up keeps no card open.
import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  servicesOf,
  summaryStateOf,
} from '../../../tests/support/inject-ui';
import { DRAWN, FULL_NAME } from '../../../tests/support/note-card-ui';
import { InjectFrame } from './inject-services';
import { createMounter, type Mounter } from './mount';
import { RepoPagePanel } from './RepoPagePanel';

let mounter: Mounter | null = null;

afterEach(() => {
  act(() => {
    mounter?.clear();
  });
  mounter = null;
  document.body.replaceChildren();
});

/** The panel as the content script mounts it: in a closed shadow root after a title. */
async function mountedPanel(): Promise<ShadowRoot> {
  const anchor = document.body.appendChild(document.createElement('h1'));
  const mount = createMounter({ sheet: new CSSStyleSheet() });
  mounter = mount;
  const send = fakeSend({
    'annotations/state': libraryStateOf({ summary: summaryStateOf(DRAWN) }),
    'annotations/get': { annotation: null },
    'links/listByOwner': { links: [] },
  });
  const node = (
    <InjectFrame services={servicesOf(send)} locale="en">
      <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />
    </InjectFrame>
  );
  const spec = { key: 'panel:toolkit', kind: 'panel', anchor, placement: 'after' } as const;
  const { shadow } = await act(() => Promise.resolve(mount.mount(spec, node)));
  await waitFor(() => {
    expect(shadow.querySelector('.ro-note-open')).not.toBeNull();
  });
  return shadow;
}

function inRoot(shadow: ShadowRoot, selector: string): HTMLElement {
  const found = shadow.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`No ${selector} in the panel.`);
  }
  return found;
}

/** Opens the card with a click of the note, and gives it. */
function opened(shadow: ShadowRoot): HTMLElement {
  fireEvent.click(inRoot(shadow, '.ro-note-open'));
  return inRoot(shadow, '.ro-note-card');
}

describe('the note card in its closed shadow root', () => {
  it('closes on a press on the head of its own panel, and stays on a press in the card', async () => {
    const shadow = await mountedPanel();
    const card = opened(shadow);

    fireEvent.pointerDown(inRoot(shadow, '.ro-card-link'));
    expect(card.isConnected).toBe(true);
    fireEvent.pointerDown(inRoot(shadow, '.ro-panel-head'));

    expect(shadow.querySelector('.ro-note-card')).toBeNull();
  });

  it('closes on a press on the page', async () => {
    const shadow = await mountedPanel();
    opened(shadow);

    fireEvent.pointerDown(document.body);

    expect(shadow.querySelector('.ro-note-card')).toBeNull();
  });

  it('closes on Escape inside the root, and gives the focus back to the note', async () => {
    const shadow = await mountedPanel();
    opened(shadow);
    const link = inRoot(shadow, '.ro-card-link');
    link.focus();
    expect(shadow.activeElement).toBe(link);

    fireEvent.keyDown(link, { key: 'Escape' });

    expect(shadow.querySelector('.ro-note-card')).toBeNull();
    expect(shadow.activeElement).toBe(inRoot(shadow, '.ro-note-open'));
  });

  it('closes on Escape on the page, and leaves the focus where it is', async () => {
    const shadow = await mountedPanel();
    const outside = document.body.appendChild(document.createElement('input'));
    opened(shadow);
    outside.focus();

    fireEvent.keyDown(outside, { key: 'Escape' });

    expect(shadow.querySelector('.ro-note-card')).toBeNull();
    expect(document.activeElement).toBe(outside);
  });

  it('closes on Escape on the page even when a handler of the page stops it on its way up', async () => {
    const shadow = await mountedPanel();
    const outside = document.body.appendChild(document.createElement('input'));
    outside.addEventListener('keydown', (event) => {
      event.stopPropagation();
    });
    opened(shadow);
    outside.focus();

    fireEvent.keyDown(outside, { key: 'Escape' });

    expect(shadow.querySelector('.ro-note-card')).toBeNull();
  });
});
