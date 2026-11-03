import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { server } from '../msw/server';

const API = 'https://api.example.test';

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
    await expect(fetch(`${API}/unhandled`)).rejects.toThrow(TypeError);
  });

  it('starts every test with an empty fake extension storage', async () => {
    expect(await fakeBrowser.storage.local.get()).toEqual({});
    await fakeBrowser.storage.local.set({ probe: 1 });
    expect(await fakeBrowser.storage.local.get('probe')).toEqual({ probe: 1 });
  });
});
