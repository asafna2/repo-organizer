// @vitest-environment jsdom
// UI security review L-2: a page can make our host invisible with its own CSS (opacity, visibility)
// and put it under the person's next click, so the actions that disclose the repository's data or
// spend the token ("Show details", "Save in extension", "Import from <login>") act only on a host
// the person can see. The check reads the host of the clicked element's closed root, while the
// click is dispatched (afterwards the browser clears a target inside a shadow root).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHostShown } from './visibility';

afterEach(() => {
  document.body.replaceChildren();
});

/** A button inside a closed shadow root of a host under `parent`; `check` clicks it. */
function hostUnder(parent: HTMLElement = document.body) {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'closed' });
  const button = document.createElement('button');
  shadow.append(button);
  parent.append(host);
  const check = (): boolean => {
    let shown: readonly boolean[] = [];
    button.addEventListener(
      'click',
      (event) => {
        shown = [isHostShown(event)];
      },
      { once: true },
    );
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    return shown[0] ?? false;
  };
  return { host, check };
}

describe('isHostShown', () => {
  it('is true for a click inside a host the page left alone', () => {
    expect(hostUnder().check()).toBe(true);
  });

  it('is false when the page made the host or one of its ancestors (nearly) transparent', () => {
    const own = hostUnder();
    own.host.setAttribute('style', 'opacity: 0');
    const wrapper = document.createElement('div');
    wrapper.setAttribute('style', 'opacity: 0.01');
    document.body.append(wrapper);

    expect(own.check()).toBe(false);
    expect(hostUnder(wrapper).check()).toBe(false);
  });

  it('is false when the page hid the host, or took it out of the page', () => {
    const hidden = hostUnder();
    hidden.host.setAttribute('style', 'visibility: hidden');
    const gone = hostUnder();
    gone.host.remove();

    expect(hidden.check()).toBe(false);
    expect(gone.check()).toBe(false);
  });

  it('is false for an event outside any shadow root of ours', () => {
    const button = document.createElement('button');
    document.body.append(button);
    let shown: readonly boolean[] = [];
    button.addEventListener('click', (event) => {
      shown = [isHostShown(event)];
    });

    button.dispatchEvent(new MouseEvent('click'));

    expect(shown).toEqual([false]);
  });

  // Security review LOW-1, code review L-A: the walk read only opacity, so a filter, a mask or a
  // blend mode on an ancestor (`filter: opacity(0)`) hid the host from the person and not from
  // the check; a transform or a zoom can shrink it to a dot or blow it up over the page.
  it.each([
    ['a filter', 'filter: opacity(0)'],
    ['a mask image', 'mask-image: linear-gradient(transparent, transparent)'],
    ['a blend mode', 'mix-blend-mode: multiply'],
    ['a transform', 'transform: scale(0.01)'],
    ['a translation', 'translate: 0 -4000px'],
    ['a scale', 'scale: 0.01'],
    ['a rotation', 'rotate: 180deg'],
    ['a zoom', 'zoom: 0.05'],
  ])('is false when an ancestor has %s', (_label, style) => {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('style', style);
    document.body.append(wrapper);

    expect(hostUnder(wrapper).check()).toBe(false);
  });

  it('is false for a host larger than the window', () => {
    const { host, check } = hostUnder();
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, window.innerWidth + 1, 40),
    );
    const tall = hostUnder();
    vi.spyOn(tall.host, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 300, window.innerHeight + 1),
    );

    expect(check()).toBe(false);
    expect(tall.check()).toBe(false);
  });

  it('asks checkVisibility with both spellings of its options, and follows its answer', () => {
    const shown = hostUnder();
    const hidden = hostUnder();
    const yes = vi.fn(() => true);
    const no = vi.fn(() => false);
    // eslint-disable-next-line functional/immutable-data -- jsdom has no checkVisibility to spy on.
    Object.defineProperty(shown.host, 'checkVisibility', { value: yes });
    // eslint-disable-next-line functional/immutable-data -- jsdom has no checkVisibility to spy on.
    Object.defineProperty(hidden.host, 'checkVisibility', { value: no });

    expect(shown.check()).toBe(true);
    expect(hidden.check()).toBe(false);
    expect(yes).toHaveBeenCalledWith({
      opacityProperty: true,
      visibilityProperty: true,
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  });
});
