// T7.08, PRD 3.10: every injected piece lives in its own host next to a GitHub anchor, inside a
// closed shadow root that takes its styles only through adoptedStyleSheets (no <style>, no
// <link>). Mounting is idempotent by key: a second render of the same page, or an SPA navigation
// that renders it again, never duplicates a badge, and a card GitHub replaced gets a fresh host.
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOST_ATTRIBUTE, createMounter, type Mounter } from './mount';

function card(text: string): { readonly card: HTMLElement; readonly heading: HTMLElement } {
  const box = document.createElement('div');
  const heading = document.createElement('h3');
  heading.append(text);
  box.append(heading);
  return { card: box, heading };
}

/** A main element with two cards, each a div around an h3, in place of the whole body. */
function page(): { readonly first: HTMLElement; readonly second: HTMLElement } {
  const main = document.createElement('main');
  const one = card('first');
  const two = card('second');
  main.append(one.card, two.card);
  document.body.replaceChildren(main);
  return { first: one.heading, second: two.heading };
}

function hosts(): readonly Element[] {
  return Array.from(document.querySelectorAll(`[${HOST_ATTRIBUTE}]`));
}

const sheet = new CSSStyleSheet();
let mounter: Mounter | null = null;

function mounterOf(): Mounter {
  mounter = createMounter({ sheet });
  return mounter;
}

afterEach(() => {
  act(() => {
    mounter?.clear();
  });
  mounter = null;
  document.body.replaceChildren();
});

describe('createMounter', () => {
  it('mounts a piece in a closed shadow root right after its anchor', async () => {
    const { first } = page();
    const mount = mounterOf();

    const piece = await act(() =>
      Promise.resolve(
        mount.mount({ key: 'badge:a/b', kind: 'badge', anchor: first, placement: 'after' }, 'hi'),
      ),
    );

    expect(first.nextElementSibling).toBe(piece.host);
    expect(piece.host.getAttribute(HOST_ATTRIBUTE)).toBe('badge');
    expect(piece.host.shadowRoot).toBeNull();
    expect(piece.shadow.textContent).toBe('hi');
    expect(piece.shadow.adoptedStyleSheets).toEqual([sheet]);
    expect(piece.shadow.querySelector('style, link')).toBeNull();
  });

  it('renders the same key again in place, never a second host', async () => {
    const { first } = page();
    const mount = mounterOf();
    const spec = { key: 'badge:a/b', kind: 'badge', anchor: first, placement: 'after' } as const;

    const before = await act(() => Promise.resolve(mount.mount(spec, 'one')));
    const after = await act(() => Promise.resolve(mount.mount(spec, 'two')));

    expect(after.host).toBe(before.host);
    expect(after.shadow.textContent).toBe('two');
    expect(hosts()).toHaveLength(1);
  });

  it('mounts a fresh host when GitHub replaced the anchor of a key', async () => {
    const { first } = page();
    const mount = mounterOf();
    const old = await act(() =>
      Promise.resolve(
        mount.mount({ key: 'badge:a/b', kind: 'badge', anchor: first, placement: 'after' }, 'old'),
      ),
    );
    const { second } = page();

    const fresh = await act(() =>
      Promise.resolve(
        mount.mount({ key: 'badge:a/b', kind: 'badge', anchor: second, placement: 'after' }, 'new'),
      ),
    );

    expect(old.host.isConnected).toBe(false);
    expect(second.nextElementSibling).toBe(fresh.host);
    expect(fresh.shadow.textContent).toBe('new');
    expect(hosts()).toHaveLength(1);
  });

  it('places a piece before its anchor or as the anchor first child', async () => {
    const { first, second } = page();
    const mount = mounterOf();
    const main = document.querySelector('main');
    if (main === null) {
      throw new Error('The test page has no main.');
    }

    const before = await act(() =>
      Promise.resolve(
        mount.mount({ key: 'before', kind: 'toolbar', anchor: second, placement: 'before' }, 'b'),
      ),
    );
    const prepended = await act(() =>
      Promise.resolve(
        mount.mount({ key: 'start', kind: 'toolbar', anchor: main, placement: 'prepend' }, 'p'),
      ),
    );

    expect(second.previousElementSibling).toBe(before.host);
    expect(main.firstElementChild).toBe(prepended.host);
    expect(first.isConnected).toBe(true);
  });

  it('keeps only the named keys on prune, and removes every piece on clear', () => {
    const { first, second } = page();
    const mount = mounterOf();
    act(() => {
      mount.mount({ key: 'one', kind: 'badge', anchor: first, placement: 'after' }, '1');
      mount.mount({ key: 'two', kind: 'badge', anchor: second, placement: 'after' }, '2');
    });

    act(() => {
      mount.prune(new Set(['two']));
    });

    expect(hosts()).toHaveLength(1);
    expect(second.nextElementSibling?.getAttribute(HOST_ATTRIBUTE)).toBe('badge');

    act(() => {
      mount.clear();
    });

    expect(hosts()).toEqual([]);
    expect(mount.keys()).toEqual([]);
  });

  // Code review H2: key events are composed, and GitHub's document listeners see the host as the
  // target, so its hotkeys (`s`, `t`, `.`) would take the keys typed into our fields.
  it('keeps the keys typed in a piece from the page, and still gives them to the piece', async () => {
    const { first } = page();
    const mount = mounterOf();
    const onPage = vi.fn();
    const onField = vi.fn();
    const types = ['keydown', 'keypress', 'keyup'] as const;
    types.forEach((type) => {
      document.addEventListener(type, onPage);
    });
    const piece = await act(() =>
      Promise.resolve(
        mount.mount(
          { key: 'panel:a/b', kind: 'panel', anchor: first, placement: 'after' },
          <input aria-label="field" onKeyDown={onField} />,
        ),
      ),
    );

    const field = piece.shadow.querySelector('input');
    types.forEach((type) => {
      field?.dispatchEvent(new KeyboardEvent(type, { key: 's', bubbles: true, composed: true }));
    });
    types.forEach((type) => {
      document.removeEventListener(type, onPage);
    });

    expect(onPage).not.toHaveBeenCalled();
    expect(onField).toHaveBeenCalledTimes(1);
  });

  // Code review H1: GitHub may remove a card or a header without a URL change; the observer then
  // renders the page again, and the mount gets a fresh host.
  it('is stale once a host or an anchor left the page, and fresh again after a mount', () => {
    const { first, second } = page();
    const mount = mounterOf();
    const badge = { key: 'one', kind: 'badge', anchor: first, placement: 'after' } as const;
    act(() => {
      mount.mount(badge, '1');
      mount.mount({ key: 'two', kind: 'badge', anchor: second, placement: 'after' }, '2');
    });
    expect(mount.stale()).toBe(false);

    hosts()[0]?.remove();
    expect(mount.stale()).toBe(true);
    act(() => {
      mount.mount(badge, '1');
    });
    expect(mount.stale()).toBe(false);

    second.remove();
    expect(mount.stale()).toBe(true);
  });

  // Security review LOW-1: a page may move a host into a wrapper of its own (transparent, or one
  // it moves), where it is still connected with the same anchor. A host away from its anchor is
  // stale, and the next mount puts a fresh one back in its place.
  it.each([
    ['after', (anchor: HTMLElement) => anchor.nextElementSibling],
    ['before', (anchor: HTMLElement) => anchor.previousElementSibling],
    ['prepend', (anchor: HTMLElement) => anchor.firstElementChild],
  ] as const)(
    'puts back a host the page moved away from its anchor (%s)',
    async (placement, at) => {
      const { first } = page();
      const anchor = placement === 'prepend' ? (first.parentElement ?? first) : first;
      const mount = mounterOf();
      const spec = { key: 'piece', kind: 'toolbar', anchor, placement } as const;
      const moved = await act(() => Promise.resolve(mount.mount(spec, 'shown')));
      const wrapper = document.createElement('div');
      document.body.append(wrapper);
      wrapper.append(moved.host);

      expect(mount.stale()).toBe(true);
      const fresh = await act(() => Promise.resolve(mount.mount(spec, 'shown')));

      expect(moved.host.isConnected).toBe(false);
      expect(at(anchor)).toBe(fresh.host);
      expect(mount.stale()).toBe(false);
    },
  );

  // Code review L2: GitHub may put an element of its own between the anchor and the host. The
  // host still has the anchor's parent, so it stays, with an open panel and its forms in it.
  it.each([
    ['after', (anchor: HTMLElement, element: HTMLElement) => anchor.after(element)],
    ['before', (anchor: HTMLElement, element: HTMLElement) => anchor.before(element)],
  ] as const)(
    'keeps a host beside its anchor when GitHub adds an element between them (%s)',
    async (placement, insert) => {
      const { first } = page();
      const mount = mounterOf();
      const spec = { key: 'piece', kind: 'panel', anchor: first, placement } as const;
      const placed = await act(() => Promise.resolve(mount.mount(spec, 'shown')));

      insert(first, document.createElement('span'));

      expect(mount.stale()).toBe(false);
      const again = await act(() => Promise.resolve(mount.mount(spec, 'shown')));
      expect(again.host).toBe(placed.host);
    },
  );

  it('sweeps hosts it does not own, such as an empty copy from a page snapshot', () => {
    const { first } = page();
    const stale = document.createElement('div');
    stale.setAttribute(HOST_ATTRIBUTE, 'badge');
    first.after(stale);
    const mount = mounterOf();

    act(() => {
      mount.mount({ key: 'one', kind: 'badge', anchor: first, placement: 'after' }, '1');
      mount.prune(new Set(['one']));
    });

    expect(stale.isConnected).toBe(false);
    expect(hosts()).toHaveLength(1);
  });
});
