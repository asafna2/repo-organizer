import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { createLogger } from '@/shared/logger';
import { popupRootOptions } from './popup-start';

// Code review P2-L1: an error while the popup draws (in a component or an effect) goes through
// React's uncaught-error path, which unmounts the root and left the popup empty. The root's
// `onUncaughtError` says so in the page with the alert of a failed load, logs it, and hands it to
// the browser (P2-L2).

function Broken(): never {
  throw new Error('Cannot read the tab: see chrome-extension://abcdef/popup.html?debug=1');
}

beforeEach(() => {
  document.documentElement.setAttribute('lang', 'en');
  const root = document.createElement('div');
  root.setAttribute('id', 'root');
  root.append(document.createElement('div'));
  document.body.replaceChildren(root);
});

describe('popupRootOptions', () => {
  it('says so in the page when the popup fails while it draws', async () => {
    const container = document.getElementById('root');
    if (container === null) {
      throw new Error('No #root.');
    }
    const log = createLogger({ dev: false });
    const report = vi.fn();
    // React's act() rethrows a render error at its end; the popup runs outside act, as here.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    const root = createRoot(container, popupRootOptions({ logger: log, report }));

    root.render(<Broken />);

    await vi.waitFor(() => {
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(en['popup.loadFailed']);
    });
    expect(container.children).toHaveLength(1);
    expect(report).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
    expect(log.entries()).toEqual([
      expect.objectContaining({
        level: 'error',
        context: {
          error: 'Error',
          message: 'Cannot read the tab: see chrome-extension://abcdef/popup.html',
        },
      }),
    ]);
  });
});
