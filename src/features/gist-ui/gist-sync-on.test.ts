import { describe, expect, it, vi } from 'vitest';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { gistSyncOnOf, type GistStatusState } from './use-gist-status';

// D62, review F7: the export reminder waits for the Gist state, and shows as before when the
// state could not be read.

function state(fields: Partial<GistStatusState>): GistStatusState {
  return { status: null, error: null, setStatus: vi.fn(), refresh: vi.fn(), ...fields };
}

describe('gistSyncOnOf', () => {
  it('reads the sync on or off from the state', () => {
    expect(gistSyncOnOf(state({ status: gistOn() }))).toBe(true);
    expect(gistSyncOnOf(state({ status: gistStatus() }))).toBe(false);
  });

  it('is unknown until the state was read, and off when it could not be', () => {
    expect(gistSyncOnOf(state({}))).toBeNull();
    expect(gistSyncOnOf(state({ error: 'errors.messaging.unavailable' }))).toBe(false);
  });
});
