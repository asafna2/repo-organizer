import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  UI_NOW,
  UI_ZONE,
  fakeReminders,
  renderFollowUps,
} from '../../../tests/support/follow-up-ui';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { quickPickAt } from './due-calc';
import { FollowUpPicker } from './FollowUpPicker';

// T5.07 (Main.dc.html, PRD Phase 5 step 2): the four quick picks (tomorrow 09:00, in 3 days, in a
// week, in a month, all at 09:00 local), another date with an optional time (09:00 without one),
// and an optional reason. A date that was written refreshes the reminders and is handed back.
beforeEach(async () => {
  await getDb().followUps.clear();
});

function quickPicks(): HTMLElement {
  return screen.getByRole('group', { name: en['followUps.picker.quick'] });
}

describe('FollowUpPicker', () => {
  it('hints today as the earliest date, in the page zone (review L6)', () => {
    // UI_NOW is 12:00 on 3 November in Jerusalem; 23:30 UTC that day is already the 4th there.
    const { unmount } = renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} />);
    expect(screen.getByLabelText(en['followUps.picker.date']).getAttribute('min')).toBe(
      '2026-11-03',
    );
    unmount();

    renderFollowUps('en', <FollowUpPicker repoId={7} now={Date.parse('2026-11-03T23:30:00Z')} />);
    expect(screen.getByLabelText(en['followUps.picker.date']).getAttribute('min')).toBe(
      '2026-11-04',
    );
  });

  it('offers the four quick picks, in English and in Hebrew', () => {
    const { unmount } = renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} />);
    expect(
      within(quickPicks())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      en['followUps.pick.tomorrow'],
      en['followUps.pick.in3Days'],
      en['followUps.pick.inWeek'],
      en['followUps.pick.inMonth'],
    ]);
    unmount();

    renderFollowUps('he', <FollowUpPicker repoId={7} now={UI_NOW} />);
    expect(screen.getByRole('button', { name: he['followUps.pick.inMonth'] })).toBeDefined();
  });

  it('sets a quick pick at 09:00 local time with the reason, and refreshes the reminders', async () => {
    const reminders = fakeReminders();
    const onSet = vi.fn();
    renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} onSet={onSet} />, reminders);

    fireEvent.change(screen.getByLabelText(en['followUps.picker.reason']), {
      target: { value: '  Check the release notes  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: en['followUps.pick.tomorrow'] }));

    await waitFor(() => {
      expect(onSet).toHaveBeenCalledOnce();
    });
    const stored = await getDb().followUps.get(7);
    expect(stored?.dueAt).toBe(new Date(quickPickAt('tomorrow', UI_NOW, UI_ZONE)).toISOString());
    expect(stored?.dueAt).toBe('2026-11-04T07:00:00.000Z');
    expect(stored?.reason).toBe('Check the release notes');
    expect(reminders.refresh).toHaveBeenCalledOnce();
  });

  it('sets another date at the time given, or at 09:00 without one', async () => {
    const onSet = vi.fn();
    renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} onSet={onSet} />);
    const date = screen.getByLabelText(en['followUps.picker.date']);
    const time = screen.getByLabelText(en['followUps.picker.time']);
    const set = screen.getByRole('button', { name: en['followUps.picker.set'] });

    fireEvent.change(date, { target: { value: '2026-12-24' } });
    fireEvent.change(time, { target: { value: '18:30' } });
    fireEvent.click(set);
    await waitFor(() => {
      expect(onSet).toHaveBeenCalledTimes(1);
    });
    expect((await getDb().followUps.get(7))?.dueAt).toBe('2026-12-24T16:30:00.000Z');

    fireEvent.change(time, { target: { value: '' } });
    fireEvent.click(set);
    await waitFor(() => {
      expect(onSet).toHaveBeenCalledTimes(2);
    });
    expect((await getDb().followUps.get(7))?.dueAt).toBe('2026-12-24T07:00:00.000Z');
  });

  it('says why a date without a day cannot be set, and writes nothing', async () => {
    const reminders = fakeReminders();
    renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} />, reminders);

    fireEvent.click(screen.getByRole('button', { name: en['followUps.picker.set'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.followUps.invalidDate']);
    expect(await getDb().followUps.count()).toBe(0);
    expect(reminders.refresh).not.toHaveBeenCalled();
  });

  it('starts from the reason of the open follow-up', () => {
    renderFollowUps('en', <FollowUpPicker repoId={7} now={UI_NOW} reason="Read the sync code" />);

    expect(screen.getByLabelText<HTMLInputElement>(en['followUps.picker.reason']).value).toBe(
      'Read the sync code',
    );
  });
});
