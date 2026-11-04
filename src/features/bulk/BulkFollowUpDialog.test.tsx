import { fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  BulkPane,
  barButton,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { fakeReminders } from '../../../tests/support/follow-up-ui';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { FollowUpServicesProvider } from '@/features/follow-ups/follow-up-services';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';

// T6.08 (FR-08): the follow-up picker of the bulk bar. Another date, with an optional time and
// reason, goes to the preview in the page's time zone (here UTC); a date that does not exist is
// refused there, with the reason, and nothing is planned; Cancel closes the picker.

const db = getDb();

async function openPicker(): Promise<HTMLElement> {
  const views = await seedViews(db, 3);
  renderIn(
    'en',
    <FollowUpServicesProvider value={{ reminders: fakeReminders(), timeZone: 'UTC' }}>
      <BulkPane db={db} views={views} />
    </FollowUpServicesProvider>,
  );
  selectRepo(1);
  selectRepo(2);
  fireEvent.click(barButton(en['bulk.action.followUp']));
  return dialogNamed('Follow-up of 2 repositories');
}

function field(picker: HTMLElement, label: string, value: string): void {
  fireEvent.change(within(picker).getByLabelText(label), { target: { value } });
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  fakeBrowser.reset();
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('the bulk follow-up picker', () => {
  it('sets another date and time with a reason through the preview', async () => {
    const picker = await openPicker();
    field(picker, en['followUps.picker.reason'], 'Check the release notes');
    field(picker, en['followUps.picker.date'], '2030-01-15');
    field(picker, en['followUps.picker.time'], '10:30');
    fireEvent.click(within(picker).getByRole('button', { name: en['followUps.picker.set'] }));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(plain(preview.textContent)).toContain('Set the follow-up to');
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 2 repositories' }));

    await waitFor(async () => {
      expect((await db.followUps.toArray()).filter(isLive)).toHaveLength(2);
    });
    const followUps = (await db.followUps.toArray()).filter(isLive);
    expect(followUps.map((followUp) => [followUp.repoId, followUp.dueAt, followUp.reason])).toEqual(
      [
        [1, '2030-01-15T10:30:00.000Z', 'Check the release notes'],
        [2, '2030-01-15T10:30:00.000Z', 'Check the release notes'],
      ],
    );
  });

  it('refuses a date that is not a date, says why, and plans nothing', async () => {
    const picker = await openPicker();
    fireEvent.click(within(picker).getByRole('button', { name: en['followUps.picker.set'] }));

    expect(within(picker).getByRole('alert').textContent).toBe(en['errors.followUps.invalidDate']);
    expect(dialogNamed('Follow-up of 2 repositories')).toBe(picker);
    expect(await db.followUps.count()).toBe(0);
  });

  it('closes on Cancel without a plan', async () => {
    const picker = await openPicker();
    fireEvent.click(within(picker).getByRole('button', { name: en['bulk.cancel'] }));

    await waitFor(() => {
      expect(picker.isConnected).toBe(false);
    });
    expect(await db.followUps.count()).toBe(0);
  });
});
