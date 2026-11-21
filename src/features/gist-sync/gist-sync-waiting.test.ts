// Round 3 code review L3-1: more waiting notes than the state keeps must not make the state save
// throw (the run would end with the phase left at "running"). The state keeps the first ones and
// the full count.
import { describe, expect, it } from 'vitest';
import { testDevice } from '../../../tests/support/gist-sync';
import { loadGistState, updateGistState } from './gist-state-store';
import { recordSuccess } from './gist-sync';

describe('recordSuccess with many waiting notes (L3-1)', () => {
  it('keeps the first ones and the count, and ends the run idle', async () => {
    const a = testDevice('device-a');
    await updateGistState(a.db, (state) => ({ ...state, enabled: true, phase: 'running' }));
    const waitingNotes = Array.from({ length: 1200 }, (_, i) => i + 1);

    const outcome = await recordSuccess(a.deps, {
      pushed: true,
      written: 0,
      conflicts: 0,
      repairs: 0,
      attempts: 1,
      nearLimit: false,
      skipped: 0,
      clamped: 0,
      syncedStamp: null,
      waitingNotes,
      unwritableNotes: [],
    });
    const state = await loadGistState(a.db);

    expect(outcome.status).toBe('synced');
    expect(state.phase).toBe('idle');
    expect(state.waitingNotes).toHaveLength(1000);
    expect(state.waitingNoteCount).toBe(1200);
  });
});
