// Reminder notifications (PRD 3.6, T5.06): up to three due items notify one by one, each under a
// stable id of its own repository (a repeat replaces it instead of stacking), and more than three
// give one summary. Without the optional permission, or where the API is missing (Chromium
// exposes it only while the permission is granted), nothing is shown and the badge alone tells.
// An item the browser refused to show is left out of `notified`, so the next check tries again.
// The text is in the interface language and names a repository by `owner/name` only. A reason
// may be private (tombstones drop it), and notifications show on lock screens, so it is shown
// only for a repository the library knows to be public; a private one, or one only saved or
// unknown, gets the default message (review L10). Snooze buttons wait for the capability check
// of T10.04 (A17): Firefox refuses them.
import { browser, type Browser } from 'wxt/browser';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp } from '@/shared/db/types';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locale';
import { createTranslator, type Translate } from '@/shared/i18n/translate';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { FOLLOW_UP_ICON_URL } from './notification-icon';
import { hasNotificationPermission, type PermissionsApi } from './notification-permission';

/** Up to this many due items notify one by one; more give one summary. */
export const SUMMARY_THRESHOLD = 3;
export const FOLLOW_UP_NOTIFICATION_PREFIX = 'follow-up:';
export const SUMMARY_NOTIFICATION_ID = 'follow-up:summary';

/** The part of `browser.notifications` the notifier uses. */
export interface NotificationsApi {
  create(id: string, options: Browser.notifications.NotificationCreateOptions): Promise<string>;
  clear(id: string): Promise<boolean>;
}

export interface NotifierDeps {
  readonly db?: RepoOrganizerDb;
  /** Read at each call: Chromium has the API only while the permission is granted. */
  readonly notifications?: () => NotificationsApi | undefined;
  readonly permissions?: PermissionsApi;
  /** The interface language; Hebrew (the default locale) until settings are wired. */
  readonly locale?: () => Promise<Locale>;
  readonly iconUrl?: string;
  readonly logger?: Logger;
}

export type NotifyOutcome =
  | { readonly kind: 'nothing-due' }
  | { readonly kind: 'badge-only' }
  | { readonly kind: 'items' | 'summary'; readonly notified: readonly number[] };

export interface Notifier {
  readonly notify: (items: readonly FollowUp[]) => Promise<NotifyOutcome>;
}

interface Context {
  readonly db: RepoOrganizerDb;
  readonly notifications: () => NotificationsApi | undefined;
  readonly permissions: PermissionsApi | undefined;
  readonly locale: () => Promise<Locale>;
  readonly iconUrl: string;
  readonly log: Logger;
}

interface Texts {
  readonly t: Translate;
  readonly nameOf: (repoId: number) => string;
  /** Whether the library knows the repository and it is not private. */
  readonly isPublic: (repoId: number) => boolean;
}

interface RepoLabel {
  readonly name: string;
  readonly isPublic: boolean;
}

type CreateOptions = Browser.notifications.NotificationCreateOptions;

export function followUpNotificationId(repoId: number): string {
  return `${FOLLOW_UP_NOTIFICATION_PREFIX}${String(repoId)}`;
}

/** Whether a notification id is one of the reminders (another feature may notify too). */
export function isFollowUpNotification(id: string): boolean {
  return id.startsWith(FOLLOW_UP_NOTIFICATION_PREFIX);
}

/**
 * `owner/name` of each repository, from the corpus, else from its saved record, and whether it is
 * public: only a corpus record tells, so a saved-only repository does not count as public.
 */
async function repoLabels(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlyMap<number, RepoLabel>> {
  const keys = [...ids];
  const [repos, saved] = await Promise.all([db.repos.bulkGet(keys), db.savedRepos.bulkGet(keys)]);
  return new Map(
    ids.flatMap((id, index) => {
      const repo = repos[index];
      const name = repo?.fullName ?? saved[index]?.fullName;
      const isPublic = repo !== undefined && !repo.isPrivate;
      return name === undefined ? [] : [[id, { name, isPublic }] as const];
    }),
  );
}

async function show(
  ctx: Context,
  api: NotificationsApi,
  id: string,
  options: CreateOptions,
): Promise<boolean> {
  try {
    await api.create(id, options);
    return true;
  } catch {
    ctx.log.warn('A reminder notification could not be shown.');
    return false;
  }
}

async function showItems(
  ctx: Context,
  api: NotificationsApi,
  items: readonly FollowUp[],
  { t, nameOf, isPublic }: Texts,
): Promise<NotifyOutcome> {
  const shown = await Promise.all(
    items.map(async (item) => {
      const reason = isPublic(item.repoId) ? item.reason : null;
      const options: CreateOptions = {
        type: 'basic',
        iconUrl: ctx.iconUrl,
        title: t('followUps.notification.title', { name: nameOf(item.repoId) }),
        message: reason ?? t('followUps.notification.message'),
      };
      const id = followUpNotificationId(item.repoId);
      return (await show(ctx, api, id, options)) ? [item.repoId] : [];
    }),
  );
  return { kind: 'items', notified: shown.flat() };
}

async function showSummary(
  ctx: Context,
  api: NotificationsApi,
  items: readonly FollowUp[],
  { t, nameOf }: Texts,
): Promise<NotifyOutcome> {
  const names = items.slice(0, SUMMARY_THRESHOLD).map((item) => nameOf(item.repoId));
  const shown = await show(ctx, api, SUMMARY_NOTIFICATION_ID, {
    type: 'basic',
    iconUrl: ctx.iconUrl,
    title: t('followUps.notification.summaryTitle', { count: items.length }),
    message: t('followUps.notification.summaryMessage', { names: names.join(', ') }),
  });
  return { kind: 'summary', notified: shown ? items.map((item) => item.repoId) : [] };
}

async function notify(ctx: Context, items: readonly FollowUp[]): Promise<NotifyOutcome> {
  if (items.length === 0) {
    return { kind: 'nothing-due' };
  }
  const api = ctx.notifications();
  if (api === undefined || !(await hasNotificationPermission(ctx.permissions))) {
    return { kind: 'badge-only' };
  }
  const t = createTranslator(await ctx.locale());
  const labels = await repoLabels(
    ctx.db,
    items.map((item) => item.repoId),
  );
  const texts: Texts = {
    t,
    nameOf: (repoId) =>
      labels.get(repoId)?.name ?? t('followUps.notification.unknownRepo', { id: String(repoId) }),
    isPublic: (repoId) => labels.get(repoId)?.isPublic === true,
  };
  return items.length > SUMMARY_THRESHOLD
    ? showSummary(ctx, api, items, texts)
    : showItems(ctx, api, items, texts);
}

/** The browser's notifications API, or undefined where it is missing (no permission). */
export function browserNotifications(): NotificationsApi | undefined {
  return (browser as { readonly notifications?: NotificationsApi }).notifications;
}

export function createNotifier(deps: NotifierDeps = {}): Notifier {
  const ctx: Context = {
    db: deps.db ?? getDb(),
    notifications: deps.notifications ?? browserNotifications,
    permissions: deps.permissions,
    locale: deps.locale ?? (() => Promise.resolve(DEFAULT_LOCALE)),
    iconUrl: deps.iconUrl ?? FOLLOW_UP_ICON_URL,
    log: deps.logger ?? sharedLogger,
  };
  return { notify: (items) => notify(ctx, items) };
}
