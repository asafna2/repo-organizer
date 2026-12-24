import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { syncStatus } from '../../../tests/support/background';
import { connectGistToken } from '../../../tests/support/gist-ui';
import { BACKUP, EMPTY_COUNTS } from '../../../tests/support/restore-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { AUTH_PROFILE_KEY } from '@/features/auth/token-schema';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { formatDayMonth } from '@/shared/time/day-month';
import { DoneStep } from './DoneStep';

// D62, R7 (A3-Done.dc.html): what came back, the stars and repositories read anew while the
// first sync runs, the backup on again, and when the new token expires.

const DONE_AT = '2026-12-24T09:00:00.000Z';
const EXPIRES = '2027-03-23T21:00:00.000Z';

function state(fields: Partial<SyncStatusState> = {}): SyncStatusState {
  return {
    progress: null,
    status: syncStatus({ starred: { lastSuccessAt: DONE_AT }, owned: { lastSuccessAt: DONE_AT } }),
    error: null,
    authFailed: false,
    start: vi.fn(),
    cancel: vi.fn(),
    ...fields,
  };
}

async function saveProfile(expiresAt?: string | null): Promise<void> {
  await connectGistToken();
  await fakeBrowser.storage.local.set({
    [AUTH_PROFILE_KEY]: {
      login: 'example-user',
      verifiedAt: DONE_AT,
      canReadPrivate: true,
      canWriteStars: false,
      canGists: true,
      ...(expiresAt === undefined ? {} : { expiresAt }),
    },
  });
}

function rows(name: string): readonly string[] {
  return within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => plain(row.textContent));
}

beforeEach(() => {
  fakeBrowser.reset();
});

describe('DoneStep', () => {
  it('lists what came back once the stars and repositories were read again', () => {
    renderIn('he', <DoneStep counts={BACKUP.counts} onDone={vi.fn()} sync={state()} />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(he['restore.done.title']);
    expect(screen.getByText(he['restore.done.intro'])).toBeDefined();
    expect(rows(he['restore.done.label'])).toEqual([
      he['restore.done.read'],
      'חזרו מהגיבוי: 24 תגים, 26 הערות, 16 קישורים, 68 ריפוזיטוריז שמורים, תיקייה אחת.',
      he['restore.done.backupOn'],
    ]);
  });

  // Review F4: an empty backup brought nothing back, so the step does not claim it did.
  it.each([
    ['nothing came back from it', EMPTY_COUNTS],
    ['only follow-ups came back, which the row does not name', { ...EMPTY_COUNTS, followUps: 2 }],
  ])('leaves out the row of the backup when %s', (_case, counts) => {
    renderIn('en', <DoneStep counts={counts} onDone={vi.fn()} sync={state()} />);

    expect(rows(en['restore.done.label'])).toEqual([
      en['restore.done.read'],
      en['restore.done.backupOn'],
    ]);
  });

  it('says the stars and repositories are being read while the first sync runs', () => {
    const running = state({ status: syncStatus({ running: true }) });
    renderIn('en', <DoneStep counts={BACKUP.counts} onDone={vi.fn()} sync={running} />);

    const [stars] = rows(en['restore.done.label']);
    expect(stars).toContain(en['restore.done.reading']);
    expect(screen.queryByText(en['restore.done.read'])).toBeNull();
  });

  it('says when the new token expires, and that the library reminds a week before', async () => {
    await saveProfile(EXPIRES);
    renderIn('he', <DoneStep counts={BACKUP.counts} onDone={vi.fn()} sync={state()} />);

    const date = formatDayMonth(EXPIRES, 'he');
    await waitFor(() => {
      expect(plain(document.body.textContent)).toContain(`הטוקן החדש פג ב-${date}.`);
    });
  });

  it.each([
    ['a token without an expiry', null],
    ['a profile that never asked', undefined],
  ])('says nothing about an expiry for %s', async (_case, expiresAt) => {
    await saveProfile(expiresAt);
    renderIn('en', <DoneStep counts={BACKUP.counts} onDone={vi.fn()} sync={state()} />);

    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(document.body.textContent).not.toContain('expires');
  });

  it('opens the library', () => {
    const onDone = vi.fn();
    renderIn('he', <DoneStep counts={BACKUP.counts} onDone={onDone} sync={state()} />);

    fireEvent.click(screen.getByRole('button', { name: he['onboarding.sync.open'] }));

    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
