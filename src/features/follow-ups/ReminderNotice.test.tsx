import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakePermissions } from '../../../tests/support/follow-ups';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { ReminderNotice } from './ReminderNotice';

// T5.07, PRD 3.6, D18: the notifications permission is optional and asked for only when the user
// turns reminders on. Without it the badge alone tells what is due, and the page says so. The
// browser grants an optional permission only during the click, so the request is the first thing
// the click does.

describe('ReminderNotice', () => {
  it('says only the icon tells without the permission, and asks for it within the click', async () => {
    const permissions = fakePermissions(false);
    renderIn('en', <ReminderNotice permissions={permissions} />);

    expect(await screen.findByText(en['followUps.reminders.badgeOnly'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['followUps.reminders.enable'] }));

    expect(permissions.request).toHaveBeenCalledOnce();
    expect(await screen.findByText(en['followUps.reminders.on'])).toBeDefined();
    expect(screen.queryByRole('button', { name: en['followUps.reminders.enable'] })).toBeNull();
  });

  it('says notifications are on when they already are', async () => {
    renderIn('en', <ReminderNotice permissions={fakePermissions(true)} />);

    expect(await screen.findByText(en['followUps.reminders.on'])).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps the badge when the user declines', async () => {
    const permissions = { ...fakePermissions(false), request: vi.fn(() => Promise.resolve(false)) };
    renderIn('en', <ReminderNotice permissions={permissions} />);

    fireEvent.click(await screen.findByRole('button', { name: en['followUps.reminders.enable'] }));

    expect(await screen.findByText(en['followUps.reminders.declined'])).toBeDefined();
  });

  it('shows an alert when the browser refuses the request', async () => {
    const permissions = {
      ...fakePermissions(false),
      request: vi.fn(() => Promise.reject(new Error('not in a gesture'))),
    };
    renderIn('en', <ReminderNotice permissions={permissions} />);

    fireEvent.click(await screen.findByRole('button', { name: en['followUps.reminders.enable'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.followUps.permission']);
  });
});
