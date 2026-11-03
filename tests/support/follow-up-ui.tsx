import type { ReactElement } from 'react';
import { vi, type Mock } from 'vitest';
import {
  FollowUpServicesProvider,
  type ReminderRefresh,
} from '../../src/features/follow-ups/follow-up-services';
import type { Locale } from '../../src/shared/i18n/locale';
import { renderIn } from './ui';

// Shared helpers for the follow-up component tests (jsdom): a spy for the reminder refresh and a
// fixed time zone, so a date reads the same on every machine.

export const UI_ZONE = 'Asia/Jerusalem';
/** 12:00 in Jerusalem (UTC+2 in November). */
export const UI_NOW = Date.parse('2026-11-03T10:00:00Z');

export interface FakeReminders extends ReminderRefresh {
  readonly refresh: Mock<() => Promise<void>>;
}

export function fakeReminders(): FakeReminders {
  return { refresh: vi.fn(() => Promise.resolve()) };
}

/** Renders `ui` in `locale` with the reminder spy and the fixed zone. */
export function renderFollowUps(
  locale: Locale,
  ui: ReactElement,
  reminders: ReminderRefresh = fakeReminders(),
) {
  return renderIn(
    locale,
    <FollowUpServicesProvider value={{ reminders, timeZone: UI_ZONE }}>
      {ui}
    </FollowUpServicesProvider>,
  );
}
