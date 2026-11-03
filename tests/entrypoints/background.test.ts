// The service worker's wiring (PRD 3.1, 3.6): every listener is added synchronously on each start,
// as MV3 requires, and the follow-up reminders are registered once, next to the sync scheduler
// (T5.05). The real modules run; registerFollowUpReminders is only wrapped in a spy to count its
// calls. Entrypoints are left out of the coverage (D7), so this checks what main() registers. It
// lives here, not next to background.ts: WXT takes every file in src/entrypoints for an entrypoint.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '../../src/entrypoints/background';
import {
  ALARM_CHECK,
  CHECK_PERIOD_MINUTES,
  registerFollowUpReminders,
} from '../../src/features/follow-ups/reminder-scheduler';

vi.mock(import('../../src/features/follow-ups/reminder-scheduler'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, registerFollowUpReminders: vi.fn(actual.registerFollowUpReminders) };
});

describe('the background service worker', () => {
  it('registers the follow-up reminders once and synchronously, and they ensure their alarms', async () => {
    background.main();

    expect(registerFollowUpReminders).toHaveBeenCalledOnce();
    const [result] = vi.mocked(registerFollowUpReminders).mock.results;
    if (result?.type !== 'return') {
      throw new Error('registerFollowUpReminders did not return a scheduler.');
    }
    await result.value.idle();
    expect(await fakeBrowser.alarms.get(ALARM_CHECK)).toMatchObject({
      periodInMinutes: CHECK_PERIOD_MINUTES,
    });
  });
});
