// Runs before every test file, in both the node and the jsdom project.
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { server } from '../msw/server';

// Code review L11 (round 3): jsdom renders slowly on a loaded machine, and the default second of
// waitFor and findBy timed some focus checks out; three seconds keep them quiet.
configure({ asyncUtilTimeout: 3000 });

// jsdom lays nothing out and has no scrollIntoView. The tags' shelf keeps a pressed tag in sight
// with it (TagShelf.tsx), so the jsdom project gets one that does nothing.
if (typeof Element !== 'undefined' && !('scrollIntoView' in Element.prototype)) {
  // eslint-disable-next-line functional/immutable-data -- jsdom has no layout, so no scrolling.
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: () => undefined,
  });
}

beforeAll(() => {
  // A request without a handler fails the test instead of reaching the network
  // (msw 3 calls the option onUnhandledFrame; msw 2 called it onUnhandledRequest).
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  fakeBrowser.reset();
});

afterAll(() => {
  server.close();
});
