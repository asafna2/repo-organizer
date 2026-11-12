import { beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { trackEarly } from '@/shared/messaging/early-request';
import { mountPopup } from './mount';

vi.mock('./Popup', () => ({
  Popup: () => {
    throw new Error('The popup broke while it drew.');
  },
}));

// Code review P2-L1 and P-L8 (c): the popup's main part mounts into #root with the root options
// that say a failure while it draws in the page (popup-start.ts popupRootOptions), and throws
// without #root, for the start to say so (popup-start.test.ts).

function noAnswer() {
  return trackEarly(Promise.resolve({ delivered: false }));
}

beforeEach(() => {
  document.documentElement.setAttribute('lang', 'en');
  const root = document.createElement('div');
  root.setAttribute('id', 'root');
  root.append(document.createElement('div'));
  document.body.replaceChildren(root);
});

describe('mountPopup', () => {
  it('says so in the page when the popup fails while it draws, and tells the browser', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    // React's act() rethrows a render error at its end; the popup runs outside act, as here.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);

    mountPopup(noAnswer());

    await vi.waitFor(() => {
      const alert = document.querySelector('#root [role="alert"]');
      expect(alert?.textContent).toBe(en['popup.loadFailed']);
    });
    expect(report).toHaveBeenCalledOnce();
  });

  it('throws without #root, for the start to say so', () => {
    document.body.replaceChildren();

    expect(() => {
      mountPopup(noAnswer());
    }).toThrow('#root');
  });
});
