// T7.06 and security review L4: dashboard/open brings the dashboard to the front at a route. An
// extension page may name any route of the dashboard pattern; a github.com page only the fixed
// list of inject/content-routes.ts (the library, due, settings, an owner import, a repository).
// Code review M5: a repository's route opens with a fresh visit mark, so a dashboard tab already
// on it opens the details again.
import { describe, expect, it, vi } from 'vitest';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { fixedClock } from '@/shared/time/clock';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import { createAnnotationHandlers } from './annotation-handlers';

const getDb = setupTestDb();
const STARS = githubSender('/example-user?tab=stars');
const NOW = Date.parse('2026-11-08T10:00:00Z');

function router(db: RepoOrganizerDb, openDashboard = vi.fn(() => Promise.resolve())) {
  return appRouter(
    createAnnotationHandlers({
      db,
      openDashboard,
      viewerLogin: () => Promise.resolve('example-user'),
      clock: fixedClock(NOW),
    }),
  );
}
describe('dashboard/open', () => {
  it('opens the dashboard at an allowed route', async () => {
    const db = getDb();
    const open = vi.fn(() => Promise.resolve());

    expect(
      await ask(router(db, open), DASHBOARD_SENDER, 'dashboard/open', { route: '#/repos' }),
    ).toEqual({ success: true, data: { opened: true } });
    expect(await ask(router(db, open), STARS, 'dashboard/open', {})).toMatchObject({
      success: true,
    });
    expect(open.mock.calls).toEqual([['#/repos'], [undefined]]);
  });

  // Security review L4: a github.com page may open only the routes its UI needs.
  it.each([
    ['#/', '#/'],
    ['#/due', '#/due'],
    ['#/settings', '#/settings'],
    ['#/owner-import/example-org', '#/owner-import/example-org'],
    ['#/owner-import/Example-Org-2', '#/owner-import/Example-Org-2'],
    ['#/repo/example-org/toolkit', `#/repo/example-org/toolkit?at=${String(NOW)}`],
    ['#/repo/example-org/next.js', `#/repo/example-org/next.js?at=${String(NOW)}`],
  ])('opens the route %s for a github.com page', async (route, opened) => {
    const open = vi.fn(() => Promise.resolve());

    expect(await ask(router(getDb(), open), STARS, 'dashboard/open', { route })).toEqual({
      success: true,
      data: { opened: true },
    });
    expect(open).toHaveBeenCalledWith(opened);
  });

  it('gives the repository route of an extension page a fresh visit mark too', async () => {
    const open = vi.fn(() => Promise.resolve());
    const route = '#/repo/example-org/toolkit';

    await ask(router(getDb(), open), DASHBOARD_SENDER, 'dashboard/open', { route });

    expect(open).toHaveBeenCalledWith(`${route}?at=${String(NOW)}`);
  });

  it.each([
    '#/repos',
    '#/capture',
    '#/settings/token',
    '#/owner-import/',
    '#/owner-import/-bad-',
    '#/owner-import/example-org/x',
    '#/repo/example-org',
    '#/repo/example-org/..',
    '#/repo/settings/toolkit',
    'https://example.test',
    '#/x y',
  ])('refuses the route %s for a github.com page', async (route) => {
    const open = vi.fn(() => Promise.resolve());

    expect(await ask(router(getDb(), open), STARS, 'dashboard/open', { route })).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['https://example.test', '#/../x?y', 'javascript:alert(1)', '#/x y'])(
    'refuses the route %s for an extension page',
    async (route) => {
      const open = vi.fn(() => Promise.resolve());

      expect(
        await ask(router(getDb(), open), DASHBOARD_SENDER, 'dashboard/open', { route }),
      ).toEqual({ success: false, error: 'errors.messaging.invalid' });
      expect(open).not.toHaveBeenCalled();
    },
  );
});
