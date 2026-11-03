import { http, HttpResponse } from 'msw';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { server } from '../msw/server';

const API = 'https://api.example.test';

/** A server on 127.0.0.1 that answers every request and counts what reaches it. */
async function startLocalServer() {
  let hits = 0;
  const local = createServer((_request, response) => {
    hits += 1;
    response.end('reached');
  });
  await new Promise<void>((resolve) => {
    local.listen(0, '127.0.0.1', resolve);
  });
  const { port } = local.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    hits: () => hits,
    close: () =>
      new Promise<void>((resolve) => {
        local.close(() => {
          resolve();
        });
      }),
  };
}

describe('test setup', () => {
  it('provides IndexedDB through fake-indexeddb', () => {
    expect(globalThis.indexedDB).toBeDefined();
    expect(globalThis.IDBKeyRange).toBeDefined();
  });

  it('answers requests from msw handlers', async () => {
    server.use(http.get(`${API}/ping`, () => HttpResponse.json({ pong: true })));

    const response = await fetch(`${API}/ping`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ pong: true });
  });

  it('fails a request that has no handler instead of reaching the network', async () => {
    // The server is reachable, so only msw can make this request fail before it arrives.
    const local = await startLocalServer();
    try {
      await expect(fetch(`${local.url}/unhandled`)).rejects.toThrow(TypeError);
      expect(local.hits()).toBe(0);
    } finally {
      await local.close();
    }
  });

  it('starts every test with an empty fake extension storage', async () => {
    expect(await fakeBrowser.storage.local.get()).toEqual({});
    await fakeBrowser.storage.local.set({ probe: 1 });
    expect(await fakeBrowser.storage.local.get('probe')).toEqual({ probe: 1 });
  });
});
