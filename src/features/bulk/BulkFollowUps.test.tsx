import { fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  BulkPane,
  barButton,
  bulkStatus,
  bulkStatusText,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { fakeReminders, type FakeReminders } from '../../../tests/support/follow-up-ui';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { FollowUpServicesProvider } from '@/features/follow-ups/follow-up-services';
import { followUpNotificationId } from '@/features/follow-ups/notifier';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';

// Phase 6 UI review M3: a bulk change of follow-ups, and its undo, refresh the Phase 5 reminders
// (the badge and the next alarm) at once and take the changed repositories' reminders off the
// notification centre, as a single follow-up edit does (Phase 5 review L4).

const db = getDb();
const DUE = Date.parse('2026-11-01T09:00:00Z');

async function notified(): Promise<readonly string[]> {
  return Object.keys(await fakeBrowser.notifications.getAll());
}

function renderPane(views: Parameters<typeof BulkPane>[0]['views'], reminders: FakeReminders) {
  return renderIn(
    'en',
    <FollowUpServicesProvider value={{ reminders, timeZone: 'UTC' }}>
      <BulkPane db={db} views={views} />
    </FollowUpServicesProvider>,
  );
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  fakeBrowser.reset();
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('a bulk follow-up change', () => {
  it('refreshes the reminders and clears the notifications, after the apply and the undo', async () => {
    await seedViews(db, 3);
    const stores = createUserStores(db);
    await stores.followUps.set(1, { dueAt: DUE });
    await stores.followUps.set(2, { dueAt: DUE });
    const views = await seedViews(db, 3);
    const message = { type: 'basic' as const, title: 'due', message: 'due', iconUrl: '' };
    await fakeBrowser.notifications.create(followUpNotificationId(1), message);
    await fakeBrowser.notifications.create(followUpNotificationId(3), message);
    const reminders = fakeReminders();
    renderPane(views, reminders);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.followUp']));
    fireEvent.click(
      within(dialogNamed('Follow-up of 2 repositories')).getByRole('button', {
        name: en['bulk.followUp.clear'],
      }),
    );
    fireEvent.click(
      within(dialogNamed(en['bulk.preview.title'])).getByRole('button', {
        name: 'Apply to 2 repositories',
      }),
    );

    await waitFor(() => {
      expect(reminders.refresh).toHaveBeenCalledTimes(1);
    });
    expect(await notified()).toEqual([followUpNotificationId(3)]);

    await fakeBrowser.notifications.create(followUpNotificationId(2), message);
    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));
    await waitFor(() => {
      expect(bulkStatusText()).toContain('Undone');
    });
    await waitFor(() => {
      expect(reminders.refresh).toHaveBeenCalledTimes(2);
    });
    expect(await notified()).toEqual([followUpNotificationId(3)]);
  });
});
