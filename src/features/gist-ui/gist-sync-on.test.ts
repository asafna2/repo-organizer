import { describe, expect, it, vi } from 'vitest';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { gistBackupWorksOf, type GistStatusState } from './use-gist-status';

// D62, review F7: the export reminder waits for the Gist state, and shows as before when the
// state could not be read. Review round 2 M2: only a sync that works keeps the backup; one that
// is on but stopped (the mass-delete guard, a payload, storage or unexpected error) does not.

function state(fields: Partial<GistStatusState>): GistStatusState {
  return { status: null, error: null, setStatus: vi.fn(), refresh: vi.fn(), ...fields };
}

const AT = '2026-11-19T11:56:00.000Z';

describe('gistBackupWorksOf', () => {
  it('holds while the sync is on without an error', () => {
    expect(gistBackupWorksOf(state({ status: gistOn() }))).toBe(true);
    expect(gistBackupWorksOf(state({ status: gistStatus() }))).toBe(false);
  });

  it.each([
    ['the mass-delete guard', 'mass-delete', 'errors.gist.massDelete'],
    ['an unexpected error', 'unexpected', 'errors.gist.unexpected'],
  ] as const)('fails while the sync is on but stopped by %s', (_case, code, messageKey) => {
    const stopped = gistOn({ phase: 'error', lastError: { code, messageKey, at: AT } });

    expect(gistBackupWorksOf(state({ status: stopped }))).toBe(false);
  });

  it('is unknown until the state was read, and fails when it could not be', () => {
    expect(gistBackupWorksOf(state({}))).toBeNull();
    expect(gistBackupWorksOf(state({ error: 'errors.messaging.unavailable' }))).toBe(false);
  });
});
