import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UI_NOW, UI_ZONE, renderFollowUps } from '../../../tests/support/follow-up-ui';
import { en } from '@/shared/i18n/en';
import { quickPickAt } from './due-calc';
import { SnoozeMenu } from './SnoozeMenu';

// T5.07, Phase 5 review L3: a snooze never moves a follow-up earlier. The quick picks offered are
// only those later than its current fire time. A follow-up that is not due yet is changed rather
// than snoozed, so the action says so; when no quick pick is later, there is no menu (the picker
// of the details still takes any date).
const DAY = 24 * 60 * 60_000;

function picks(group: string): readonly (string | null)[] {
  return within(screen.getByRole('group', { name: group }))
    .getAllByRole('button')
    .map((button) => button.textContent);
}

describe('SnoozeMenu', () => {
  it('snoozes a due follow-up to any quick pick', () => {
    const onSnooze = vi.fn();
    renderFollowUps('en', <SnoozeMenu now={UI_NOW} fireAt={UI_NOW - DAY} onSnooze={onSnooze} />);

    fireEvent.click(screen.getByRole('button', { name: en['followUps.snooze'] }));

    expect(picks(en['followUps.snooze.label'])).toEqual([
      en['followUps.pick.tomorrow'],
      en['followUps.pick.in3Days'],
      en['followUps.pick.inWeek'],
      en['followUps.pick.inMonth'],
    ]);
  });

  it('changes a follow-up that is not due yet, to later quick picks only', () => {
    const onSnooze = vi.fn();
    const fireAt = quickPickAt('in3Days', UI_NOW, UI_ZONE);
    renderFollowUps('en', <SnoozeMenu now={UI_NOW} fireAt={fireAt} onSnooze={onSnooze} />);

    expect(screen.queryByRole('button', { name: en['followUps.snooze'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['followUps.change'] }));
    expect(picks(en['followUps.change.label'])).toEqual([
      en['followUps.pick.inWeek'],
      en['followUps.pick.inMonth'],
    ]);
    fireEvent.click(screen.getByRole('button', { name: en['followUps.pick.inWeek'] }));

    expect(onSnooze).toHaveBeenCalledWith(quickPickAt('inWeek', UI_NOW, UI_ZONE));
  });

  it('offers no menu when no quick pick is later than the fire time', () => {
    renderFollowUps(
      'en',
      <SnoozeMenu now={UI_NOW} fireAt={UI_NOW + 60 * DAY} onSnooze={vi.fn()} />,
    );

    expect(screen.queryByRole('button')).toBeNull();
  });
});
