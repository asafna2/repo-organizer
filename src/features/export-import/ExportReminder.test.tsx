import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { APP_VERSION } from '../../../tests/support/export-import';
import { renderIn } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { fixedClock } from '@/shared/time/clock';
import { ExportReminder } from './ExportReminder';
import { LAST_EXPORT_KEY } from './last-export';

// T3.13, Phase 3 step 7: the library reminds to export when user data exists and the last export
// (`backup.lastExportAt`) is missing or 14 days old; "Export now" downloads the file and the
// reminder goes away. Without user data there is nothing to lose, so it stays quiet. D62, review
// F7: while the Gist sync works, the backup keeps the data, so the due reminder stays quiet too.

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-11-03T10:00:00.000Z');

function renderReminder(
  hasUserData: boolean,
  download = vi.fn(),
  locale: 'en' | 'he' = 'en',
  gistBackupWorks: boolean | null = false,
) {
  renderIn(
    locale,
    <ExportReminder
      hasUserData={hasUserData}
      gistBackupWorks={gistBackupWorks}
      now={NOW}
      db={getDb()}
      appVersion={APP_VERSION}
      download={download}
      clock={fixedClock(NOW)}
    />,
  );
  return download;
}

beforeEach(async () => {
  await getDb().tags.clear();
});

describe('ExportReminder', () => {
  it('stays quiet without user data', async () => {
    renderReminder(false);
    await Promise.resolve();

    expect(screen.queryByText(en['export.banner.never'])).toBeNull();
  });

  it('asks for a first export, and goes away after "Export now"', async () => {
    const download = renderReminder(true);
    expect(await screen.findByText(en['export.banner.never'])).toBeDefined();
    expect(screen.getByRole('link', { name: en['export.banner.more'] }).getAttribute('href')).toBe(
      '#/settings',
    );

    fireEvent.click(screen.getByRole('button', { name: en['export.banner.action'] }));

    await waitFor(() => {
      expect(screen.queryByText(en['export.banner.never'])).toBeNull();
    });
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('reminds again 14 days after the last export, and not before', async () => {
    await fakeBrowser.storage.local.set({
      [LAST_EXPORT_KEY]: new Date(NOW - 15 * DAY).toISOString(),
    });
    renderReminder(true, vi.fn(), 'he');

    expect(await screen.findByText(he['export.banner.stale'])).toBeDefined();
  });

  it.each([
    ['while the Gist sync works', true],
    ['until the Gist state is known', null],
  ] as const)('stays quiet %s, with its status region kept', async (_case, gistBackupWorks) => {
    renderReminder(true, vi.fn(), 'en', gistBackupWorks);
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });

    expect(screen.queryByText(en['export.banner.never'])).toBeNull();
    expect(screen.getByRole('status')).toBeDefined();
  });

  it('stays quiet after a recent export', async () => {
    await fakeBrowser.storage.local.set({
      [LAST_EXPORT_KEY]: new Date(NOW - 2 * DAY).toISOString(),
    });
    renderReminder(true);
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });

    expect(screen.queryByText(en['export.banner.stale'])).toBeNull();
    expect(screen.queryByText(en['export.banner.never'])).toBeNull();
  });
});
