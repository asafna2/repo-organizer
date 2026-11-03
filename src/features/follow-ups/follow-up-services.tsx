// What the follow-up parts of the dashboard need from the page, in one context (T5.07): the
// reminders to refresh after an edit (the badge and the next alarm, reminder-scheduler.ts) and the
// time zone the dates are read and picked in. The dashboard uses the defaults: one scheduler for
// the page and the browser's zone. Tests provide a spy and a fixed zone.
import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import { systemTimeZone } from '@/shared/time/zoned-time';
import { createReminderScheduler } from './reminder-scheduler';

/** The part of the reminder scheduler an edit needs. */
export interface ReminderRefresh {
  /** Sets the badge to the due count and moves the next alarm; never notifies. */
  readonly refresh: () => Promise<void>;
}

export interface FollowUpServices {
  readonly reminders: ReminderRefresh;
  /** An IANA zone; the browser's when not given. */
  readonly timeZone: string;
}

let page: ReminderRefresh | null = null;

/** The page's one reminder scheduler, made on first use. */
export function pageReminders(): ReminderRefresh {
  page ??= createReminderScheduler();
  return page;
}

const FollowUpServicesContext = createContext<Partial<FollowUpServices> | null>(null);

export function FollowUpServicesProvider(props: {
  readonly value: Partial<FollowUpServices>;
  readonly children: ReactNode;
}): ReactElement {
  return <FollowUpServicesContext value={props.value}>{props.children}</FollowUpServicesContext>;
}

export function useFollowUpServices(): FollowUpServices {
  const given = useContext(FollowUpServicesContext);
  return {
    reminders: given?.reminders ?? pageReminders(),
    timeZone: given?.timeZone ?? systemTimeZone(),
  };
}
