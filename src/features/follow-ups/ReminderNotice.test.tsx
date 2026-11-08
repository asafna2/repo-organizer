import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fakePermissions } from '../../../tests/support/follow-ups';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { ReminderNotice } from './ReminderNotice';

// T5.07, PRD 3.6, D18: the notifications permission is optional and asked for only when the user
// turns reminders on. Without it the badge alone tells what is due, and the page says so. The
// browser grants an optional permission only during the click, so the request is the first thing
// the click does.

/** The visible notice only: the status region repeats the outcome for screen readers. */
const VISIBLE = { ignore: 'script, style, [role="status"]' };

describe('ReminderNotice', () => {
  it('says only the icon tells without the permission, and asks for it within the click', async () => {
    const permissions = fakePermissions(false);
    renderIn('en', <ReminderNotice permissions={permissions} />);

    expect(await screen.findByText(en['followUps.reminders.badgeOnly'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['followUps.reminders.enable'] }));

    expect(permissions.request).toHaveBeenCalledOnce();
    expect(await screen.findByText(en['followUps.reminders.on'], VISIBLE)).toBeDefined();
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

    expect(await screen.findByText(en['followUps.reminders.declined'], VISIBLE)).toBeDefined();
  });

  it('says the outcome of the request in a status region that is there before it (review M2)', async () => {
    const declining = { ...fakePermissions(false), request: vi.fn(() => Promise.resolve(false)) };
    renderIn('en', <ReminderNotice permissions={declining} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    fireEvent.click(await screen.findByRole('button', { name: en['followUps.reminders.enable'] }));
    await waitFor(() => {
      expect(status.textContent).toBe(en['followUps.reminders.declined']);
    });
    fireEvent.click(screen.getByRole('button', { name: en['followUps.reminders.enable'] }));
    await waitFor(() => {
      expect(status.textContent).toBe(en['followUps.reminders.declined']);
    });
    expect(screen.getByRole('status')).toBe(status);
  });

  it('moves the focus to the given heading when a grant takes the button away (review M2)', async () => {
    function WithHeading() {
      const heading = useRef<HTMLHeadingElement>(null);
      return (
        <section>
          <h3 ref={heading} tabIndex={-1}>
            {en['followUps.section.title']}
          </h3>
          <ReminderNotice permissions={fakePermissions(false)} focusAfterGrant={heading} />
        </section>
      );
    }
    renderIn('en', <WithHeading />);
    const enable = await screen.findByRole('button', { name: en['followUps.reminders.enable'] });
    enable.focus();

    fireEvent.click(enable);

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(en['followUps.reminders.on']);
    });
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading'));
  });

  it('tells every notice of the page about a grant made in one of them (review L5)', async () => {
    const permissions = fakePermissions(false);
    renderIn(
      'en',
      <>
        <ReminderNotice permissions={permissions} />
        <ReminderNotice permissions={permissions} />
      </>,
    );
    const [first] = await screen.findAllByRole('button', {
      name: en['followUps.reminders.enable'],
    });

    fireEvent.click(first ?? document.body);

    await waitFor(() => {
      expect(screen.getAllByText(en['followUps.reminders.on'], VISIBLE)).toHaveLength(2);
    });
    expect(screen.queryByRole('button')).toBeNull();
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
