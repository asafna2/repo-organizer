// T8.07 (PRD 3.7): an extension page arms the 30-second debounce on its own user data writes, so
// a stopped service worker still syncs them soon (an alarm wakes it; a BroadcastChannel event
// does not). Only while the sync is on.
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { T0 } from '../../../tests/support/sync-data';
import { alarmNames } from '../../../tests/support/sync-scheduler';
import { manualClock } from '@/shared/time/clock';
import { ALARM_GIST_DEBOUNCE, GIST_DEBOUNCE_MS, watchForGistDebounce } from './gist-debounce';
import { INITIAL_GIST_STATE, saveGistState } from './gist-state-store';

const testDb = setupTestDb();

function page() {
  let onChange: () => void = () => undefined;
  const clock = manualClock(T0);
  watchForGistDebounce({
    db: testDb(),
    alarms: fakeBrowser.alarms,
    clock,
    watch: (callback) => {
      onChange = callback;
      return () => undefined;
    },
  });
  return { clock, change: () => onChange() };
}

describe('watchForGistDebounce', () => {
  it('sets the debounce alarm 30 seconds after a write of the page while the sync is on', async () => {
    await saveGistState(testDb(), { ...INITIAL_GIST_STATE, enabled: true, gistId: 'abc123' });
    const { clock, change } = page();

    change();

    await expect
      .poll(async () => (await fakeBrowser.alarms.get(ALARM_GIST_DEBOUNCE))?.scheduledTime)
      .toBe(clock.now() + GIST_DEBOUNCE_MS);
  });

  it('sets nothing while the sync is off', async () => {
    const { change } = page();

    change();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(await alarmNames()).toEqual([]);
  });
});
