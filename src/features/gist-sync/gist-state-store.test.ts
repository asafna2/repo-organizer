// Second fix round: a state row of an older build (the mass-deletion fields of the first fix
// round) still reads, with the new fields at their defaults, so the sync keeps its gist.
import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { at } from '../../../tests/support/sync-data';
import { INITIAL_GIST_STATE, loadGistState } from './gist-state-store';

const testDb = setupTestDb();

describe('loadGistState', () => {
  it('reads a row with the old mass-deletion shape, the new fields at their defaults', async () => {
    const rest = Object.fromEntries(
      Object.entries(INITIAL_GIST_STATE).filter(([key]) => key !== 'allowMassDeleteToken'),
    );
    await testDb().gistState.put({
      ...rest,
      enabled: true,
      phase: 'idle',
      gistId: 'abc123',
      massDelete: { collection: 'notes', count: 60, at: at(1) },
      allowMassDelete: true,
    } as never);

    const state = await loadGistState(testDb());

    expect(state).toMatchObject({
      enabled: true,
      gistId: 'abc123',
      massDelete: null,
      allowMassDeleteToken: null,
    });
  });
});
