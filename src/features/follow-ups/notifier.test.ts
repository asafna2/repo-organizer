import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { fakePermissions } from '../../../tests/support/follow-ups';
import { createLogger } from '@/shared/logger';
import type { Locale } from '@/shared/i18n/locale';
import { FOLLOW_UP_ICON_URL } from './notification-icon';
import {
  SUMMARY_NOTIFICATION_ID,
  SUMMARY_THRESHOLD,
  createNotifier,
  followUpNotificationId,
  isFollowUpNotification,
  type NotifierDeps,
} from './notifier';

const testDb = setupTestDb();

// U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE: the translator wraps every
// string parameter in them, so a repository name keeps its direction in a Hebrew sentence. The
// fallback name is itself a message with the id as a string parameter, so it is isolated twice.
const isolated = (text: string) => `⁨${text}⁩`;

function notifier(overrides: Partial<NotifierDeps> = {}) {
  return createNotifier({
    db: testDb(),
    notifications: () => fakeBrowser.notifications,
    permissions: fakePermissions(true),
    locale: () => Promise.resolve<Locale>('en'),
    logger: createLogger({ dev: false }),
    ...overrides,
  });
}

async function seedRepos(): Promise<void> {
  await testDb().repos.bulkPut([1, 2, 3, 4].map((id) => storedRepo(id)));
  await testDb().savedRepos.put({
    repoId: 5,
    nodeId: null,
    fullName: 'example-org/saved-5',
    savedAt: '2026-11-01T10:00:00.000Z',
    importBatchId: null,
    updatedAt: '2026-11-01T10:00:00.000Z',
    deletedAt: null,
    deviceId: 'device-a',
  });
}

describe('notifier: one notification per item (PRD 3.6)', () => {
  it('names the repository and shows the reason, or a default message', async () => {
    await seedRepos();

    const outcome = await notifier().notify([
      followUpFixture(1),
      followUpFixture(5, { reason: null }),
      followUpFixture(9),
    ]);

    expect(outcome).toEqual({ kind: 'items', notified: [1, 5, 9] });
    const basic = { type: 'basic', iconUrl: FOLLOW_UP_ICON_URL };
    expect(fakeBrowser.notifications.getAllCreateOptions()).toEqual({
      'follow-up:1': {
        ...basic,
        title: `Follow-up: ${isolated('example-user/repo-1')}`,
        message: 'Check the release notes',
      },
      'follow-up:5': {
        ...basic,
        title: `Follow-up: ${isolated('example-org/saved-5')}`,
        message: 'Time to come back to this repository.',
      },
      'follow-up:9': {
        ...basic,
        title: `Follow-up: ${isolated(`Repository ${isolated('9')}`)}`,
        message: 'Time to come back to this repository.',
      },
    });
  });

  it('leaves the reason out unless the repository is known to be public (review L10)', async () => {
    await seedRepos();
    await testDb().repos.put(storedRepo(2, { isPrivate: true }));

    await notifier().notify([followUpFixture(2), followUpFixture(5), followUpFixture(9)]);

    const messages = Object.values(fakeBrowser.notifications.getAllCreateOptions()).map(
      (options) => options.message,
    );
    expect(messages).toEqual(
      Array.from({ length: 3 }, () => 'Time to come back to this repository.'),
    );
  });

  it('writes in the interface language', async () => {
    await seedRepos();

    await notifier({ locale: () => Promise.resolve<Locale>('he') }).notify([
      followUpFixture(2, { reason: null }),
    ]);

    expect(fakeBrowser.notifications.getAllCreateOptions()['follow-up:2']).toMatchObject({
      title: `מעקב: ${isolated('example-user/repo-2')}`,
      message: 'הגיע הזמן לחזור לריפו הזה.',
    });
  });

  it('has stable ids of its own', () => {
    expect(followUpNotificationId(7)).toBe('follow-up:7');
    expect(isFollowUpNotification('follow-up:7')).toBe(true);
    expect(isFollowUpNotification(SUMMARY_NOTIFICATION_ID)).toBe(true);
    expect(isFollowUpNotification('sync:done')).toBe(false);
  });
});

describe('notifier: a summary above three items', () => {
  it('shows one summary notification for more than 3 items', async () => {
    await seedRepos();
    const items = [1, 2, 3, 4].map((id) => followUpFixture(id));

    expect(await notifier().notify(items)).toEqual({ kind: 'summary', notified: [1, 2, 3, 4] });
    expect(SUMMARY_THRESHOLD).toBe(3);
    expect(fakeBrowser.notifications.getAllCreateOptions()).toEqual({
      [SUMMARY_NOTIFICATION_ID]: {
        type: 'basic',
        iconUrl: FOLLOW_UP_ICON_URL,
        title: '4 follow-ups are due',
        message: `${isolated('example-user/repo-1, example-user/repo-2, example-user/repo-3')} and more are waiting in the follow-up view.`,
      },
    });
  });

  it('shows 3 items one by one', async () => {
    await notifier().notify([1, 2, 3].map((id) => followUpFixture(id)));

    expect(Object.keys(fakeBrowser.notifications.getAllCreateOptions()).toSorted()).toEqual([
      'follow-up:1',
      'follow-up:2',
      'follow-up:3',
    ]);
  });
});

describe('notifier: without notifications', () => {
  it('shows nothing without the permission: the badge alone tells (D18)', async () => {
    const create = vi.spyOn(fakeBrowser.notifications, 'create');

    const outcome = await notifier({ permissions: fakePermissions(false) }).notify([
      followUpFixture(1),
    ]);

    expect(outcome).toEqual({ kind: 'badge-only' });
    expect(create).not.toHaveBeenCalled();
  });

  it('shows nothing where the notifications API is missing', async () => {
    expect(await notifier({ notifications: () => undefined }).notify([followUpFixture(1)])).toEqual(
      { kind: 'badge-only' },
    );
  });

  it('does nothing when nothing is due', async () => {
    expect(await notifier().notify([])).toEqual({ kind: 'nothing-due' });
  });

  it('leaves out an item the browser refused to show, so it is tried again', async () => {
    const logger = createLogger({ dev: false });
    const create = vi
      .spyOn(fakeBrowser.notifications, 'create')
      .mockRejectedValueOnce(new Error('Unable to download all specified images.'));

    const outcome = await notifier({ logger }).notify([followUpFixture(1), followUpFixture(2)]);

    expect(outcome).toEqual({ kind: 'items', notified: [2] });
    expect(create).toHaveBeenCalledTimes(2);
    expect(logger.entries().map((entry) => entry.level)).toEqual(['warn']);
  });
});

describe('notifier: defaults', () => {
  it('uses browser.notifications and the default language (English, D8)', async () => {
    const plain = createNotifier({ db: testDb(), permissions: fakePermissions(true) });

    expect(await plain.notify([followUpFixture(3)])).toEqual({ kind: 'items', notified: [3] });
    expect(fakeBrowser.notifications.getAllCreateOptions()['follow-up:3']).toMatchObject({
      title: `Follow-up: ${isolated(`Repository ${isolated('3')}`)}`,
    });
  });
});
