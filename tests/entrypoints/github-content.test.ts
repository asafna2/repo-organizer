// The github.com content script (T7.10). Security review L-1: unless told not to, WXT posts
// `<extension id>:github:wxt:content-script-started` with window.postMessage, which tells every
// script of github.com (GitHub's, or an XSS) that the extension is installed, and its id. The
// script turns that off, and its main() takes no WXT context, so the event that would end that
// context changes nothing.
import { describe, expect, it } from 'vitest';
import definition from '../../src/entrypoints/github.content/index';

describe('the github.com content script', () => {
  it('never posts its start to the page', () => {
    expect(definition.noScriptStartedPostMessage).toBe(true);
    expect(definition.matches).toEqual(['https://github.com/*']);
  });

  it('runs a main() that does not depend on the WXT context', () => {
    expect(definition.main.length).toBe(0);
  });
});
