// @vitest-environment jsdom
// UI security review L-2: a page can make our host invisible with its own CSS (opacity, visibility)
// and put it under the person's next click, so the actions that disclose the repository's data or
// spend the token ("Show details", "Save in extension", "Import from <login>") act only on a host
// the person can see. The check reads the host of the clicked element's closed root, while the
// click is dispatched (afterwards the browser clears a target inside a shadow root).
import { afterEach, describe, expect, it } from 'vitest';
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
});
