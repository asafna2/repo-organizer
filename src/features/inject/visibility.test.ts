// @vitest-environment jsdom
// UI security review L-2: a page can make our host invisible with its own CSS (opacity, visibility)
// and put it under the person's next click, so the actions that disclose the repository's data or
// spend the token ("Show details", "Save in extension", "Add from <login>") act only on a host
// the person can see. The check reads the host of the clicked element's closed root, while the
// click is dispatched (afterwards the browser clears a target inside a shadow root). Code review
// M1: what real pages and extensions do (a dark filter on html, a zoom on body, an identity
// transform, a width with a fraction) must not refuse the person's click.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HostRefusal } from '@/shared/messaging/protocol-inject';
import { hostRefusal, hostRefusalOf, isHostShown } from './visibility';

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute('style');
  document.body.removeAttribute('style');
});

/** A button inside a closed shadow root of a host under `parent`; `check` clicks it. */
function hostUnder(parent: HTMLElement = document.body) {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'closed' });
  const button = document.createElement('button');
  shadow.append(button);
  parent.append(host);
  const click = <T>(read: (event: Event) => T, fallback: T): T => {
    const listener = vi.fn(read);
    button.addEventListener('click', listener, { once: true });
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    const [result] = listener.mock.results;
    return result?.type === 'return' ? result.value : fallback;
  };
  const check = (): boolean => click(isHostShown, false);
  const reason = (): HostRefusal | null | 'none' => click(hostRefusal, 'none');
  return { host, check, reason };
}

function wrapped(style: string, parent: HTMLElement = document.body): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('style', style);
  parent.append(wrapper);
  return wrapper;
}

/** jsdom lays nothing out: the host's layout size and drawn box, as a browser would give them. */
function sized(
  host: HTMLElement,
  layout: readonly [number, number],
  drawn: readonly [number, number],
): void {
  // eslint-disable-next-line functional/immutable-data -- jsdom has no layout to measure.
  Object.defineProperty(host, 'offsetWidth', { configurable: true, value: layout[0] });
  // eslint-disable-next-line functional/immutable-data -- jsdom has no layout to measure.
  Object.defineProperty(host, 'offsetHeight', { configurable: true, value: layout[1] });
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, drawn[0], drawn[1]));
}

describe('isHostShown', () => {
  it('is true for a click inside a host the page left alone', () => {
    expect(hostUnder().check()).toBe(true);
    expect(hostUnder().reason()).toBeNull();
  });

  it('is false when the page made the host or one of its ancestors (nearly) transparent', () => {
    const own = hostUnder();
    own.host.setAttribute('style', 'opacity: 0');

    expect(own.check()).toBe(false);
    expect(hostUnder(wrapped('opacity: 0.01')).reason()).toBe('opacity');
  });

  it('is false when the page hid the host, or took it out of the page', () => {
    const hidden = hostUnder();
    hidden.host.setAttribute('style', 'visibility: hidden');
    const gone = hostUnder();
    gone.host.remove();

    expect(hidden.reason()).toBe('visibility');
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
  // the check; a zoom can shrink it to a dot.
  it.each([
    ['a filter', 'filter: opacity(0)', 'filter'],
    ['a mask image', 'mask-image: linear-gradient(transparent, transparent)', 'mask'],
    ['a blend mode', 'mix-blend-mode: multiply', 'mix-blend-mode'],
    ['a zoom', 'zoom: 0.05', 'zoom'],
  ])('names %s of an ancestor', (_label, style, reason) => {
    expect(hostUnder(wrapped(style)).reason()).toBe(reason);
  });

  // Security review LOW-6: a mask box image paints a mask of its own, whatever mask-image says.
  it('names a mask box image of an ancestor', () => {
    const wrapper = wrapped('');
    const computed = window.getComputedStyle.bind(window);
    // jsdom drops the property, so the wrapper's computed style answers it as Chromium would.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = computed(element, pseudo);
      const masked = (name: string) =>
        name === '-webkit-mask-box-image-source'
          ? 'linear-gradient(red, red)'
          : style.getPropertyValue(name);
      return element === wrapper
        ? new Proxy(style, {
            get: (target, key): unknown =>
              key === 'getPropertyValue' ? masked : (Reflect.get(target, key, target) as unknown),
          })
        : style;
    });

    expect(hostUnder(wrapper).reason()).toBe('mask');
  });

  it('multiplies the zoom of the ancestors, and lets a slight one through', () => {
    expect(hostUnder(wrapped('zoom: 0.95')).reason()).toBeNull();
    expect(hostUnder(wrapped('zoom: 0.94', wrapped('zoom: 0.94'))).reason()).toBe('zoom');
  });
});

// Code review M1: dark mode and contrast extensions filter html or body, zoom extensions zoom
// them, and pages leave identity transforms behind (translateZ(0), a finished animation).
describe('what real pages and extensions do', () => {
  it('exempts html and body from the filter, mask, blend and zoom checks', () => {
    document.documentElement.setAttribute(
      'style',
      'filter: invert(1) hue-rotate(180deg); zoom: 0.8',
    );
    document.body.setAttribute(
      'style',
      'mix-blend-mode: multiply; mask-image: linear-gradient(black, black); zoom: 1.25',
    );

    expect(hostUnder().reason()).toBeNull();
  });

  it('still multiplies the opacity of html and body', () => {
    document.body.setAttribute('style', 'opacity: 0.5');

    expect(hostUnder().reason()).toBe('opacity');
  });

  it.each([
    ['will-change', 'will-change: transform'],
    ['contain', 'contain: layout'],
    ['a sticky position', 'position: sticky; top: 0'],
    ['a little transparency', 'opacity: 0.95'],
    ['an identity transform', 'transform: translateZ(0)'],
    ['a moved box', 'translate: 0 -40px'],
  ])('lets a click through under an ancestor with %s', (_label, style) => {
    expect(hostUnder(wrapped(style)).reason()).toBeNull();
  });

  it('judges a transform by the size it draws the host at', () => {
    const shrunk = hostUnder();
    sized(shrunk.host, [300, 40], [30, 4]);
    const turned = hostUnder();
    sized(turned.host, [300, 40], [40, 300]);
    const asIs = hostUnder();
    sized(asIs.host, [300, 40], [300.4, 40]);

    expect(shrunk.reason()).toBe('transform');
    expect(turned.reason()).toBe('transform');
    expect(asIs.reason()).toBeNull();
  });

  it('takes the zoom of the page out before it judges the size', () => {
    document.documentElement.setAttribute('style', 'zoom: 0.9');
    const { host, reason } = hostUnder();
    sized(host, [600, 40], [540, 36]);

    expect(reason()).toBeNull();
  });

  it('names a host flipped away under a hidden back face', () => {
    expect(
      hostUnder(wrapped('transform: rotateY(180deg); backface-visibility: hidden')).reason(),
    ).toBe('backface-visibility');
    expect(hostUnder(wrapped('backface-visibility: hidden')).reason()).toBeNull();
  });

  // Security review LOW-4 (round 3): the individual properties turn a host in depth too: a scale
  // with a third value of -1 flips it, and a move along Z leaves the plane.
  it('names a host flipped by a scale in depth or moved along Z under a hidden back face', () => {
    const hidden = 'backface-visibility: hidden';

    expect(hostUnder(wrapped(`scale: 1 1 -1; ${hidden}`)).reason()).toBe('backface-visibility');
    expect(hostUnder(wrapped(`translate: 0 0 10px; ${hidden}`)).reason()).toBe(
      'backface-visibility',
    );
    expect(hostUnder(wrapped(`scale: 1 1; translate: 4px 2px; ${hidden}`)).reason()).toBeNull();
  });

  // Security review LOW-4 (optional) and code review L1 (round 3): html and body may filter the
  // whole page (dark mode, contrast, an SVG filter for color blindness), but not fade it out.
  it.each([
    ['an opacity under 0.9', 'opacity(0.5)'],
    ['a brightness near zero', 'brightness(0.05)'],
    ['a contrast near zero', 'contrast(5%)'],
    ['a blur', 'blur(4px)'],
  ])('refuses a page faded out on html or body with %s', (_label, filter) => {
    document.body.setAttribute('style', `filter: ${filter}`);

    expect(hostUnder().reason()).toBe('filter');
  });

  it('still lets dark mode and SVG filters on html and body through', () => {
    document.documentElement.setAttribute(
      'style',
      'filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(95%) opacity(0.95)',
    );
    document.body.setAttribute('style', 'filter: url(#protanopia) grayscale(1)');

    expect(hostUnder().reason()).toBeNull();
  });

  it('lets a host as wide as the window through when its width has a fraction', () => {
    const wide = hostUnder();
    vi.spyOn(wide.host, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, window.innerWidth + 0.4, 40),
    );

    expect(wide.reason()).toBeNull();
  });
});

describe('the window and checkVisibility', () => {
  it('is false for a host larger than the window', () => {
    const { host, reason } = hostUnder();
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, window.innerWidth + 1, 40),
    );
    const tall = hostUnder();
    vi.spyOn(tall.host, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 300, window.innerHeight + 1),
    );

    expect(reason()).toBe('size');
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
    expect(hidden.reason()).toBe('visibility');
    expect(yes).toHaveBeenCalledWith({
      opacityProperty: true,
      visibilityProperty: true,
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  });
});

// D60, security review M1 and code review M4: the hover of the note card opens it 250ms after the
// pointer came, so the host is checked again then. A stored event has lost its target by then
// (the browser clears a target inside a shadow root once the dispatch ends), so the check reads
// the host itself.
describe('hostRefusalOf', () => {
  it('names why the host itself is not shown, with the checks of a click', () => {
    const shown = hostUnder();
    const faded = hostUnder(wrapped('opacity: 0.5'));
    const hidden = hostUnder();
    hidden.host.setAttribute('style', 'visibility: hidden');
    const filtered = hostUnder(wrapped('filter: blur(2px)'));
    const gone = hostUnder();
    gone.host.remove();

    expect(hostRefusalOf(shown.host)).toBeNull();
    expect(hostRefusalOf(faded.host)).toBe('opacity');
    expect(hostRefusalOf(hidden.host)).toBe('visibility');
    expect(hostRefusalOf(filtered.host)).toBe('filter');
    expect(hostRefusalOf(gone.host)).toBe('visibility');
    expect(hostRefusalOf(null)).toBe('visibility');
  });

  it('gives a click the same answer as its host', () => {
    const faded = hostUnder(wrapped('opacity: 0.5'));

    expect(faded.reason()).toBe(hostRefusalOf(faded.host));
  });
});
