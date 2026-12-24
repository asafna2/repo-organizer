import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { APP_VERSION } from '../../../tests/support/export-import';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { fixedClock } from '@/shared/time/clock';
import { ExportReminder } from './ExportReminder';
import type * as ImportLimits from './import-limits';

// Review M2: the banner warns that the file holds private repository names and every link.
// Review M6: after "Export now" the banner stays, until it is closed, when the file is too large
// to import back or the export time could not be saved; an error names its collection. Review M4:
// the outcome is announced by a status region that stays on the page.

// A note with this text makes the export count as too large to import back.
const TOO_LARGE = 'too-large-marker';

vi.mock('./import-limits', async (importOriginal) => ({
  ...(await importOriginal<typeof ImportLimits>()),
  exportTooLargeForImport: (text: string) => text.includes(TOO_LARGE),
}));

const NOW = Date.parse('2026-11-03T10:00:00.000Z');

function renderReminder(locale: 'en' | 'he' = 'en') {
  renderIn(
    locale,
    <ExportReminder
      hasUserData
      gistBackupWorks={false}
      now={NOW}
      db={getDb()}
      appVersion={APP_VERSION}
      download={vi.fn()}
      clock={fixedClock(NOW)}
    />,
  );
}

function exportNow(): void {
  fireEvent.click(screen.getByRole('button', { name: en['export.banner.action'] }));
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all(
    [db.tags, db.repoTags, db.notes, db.links, db.savedRepos].map((t) => t.clear()),
  );
});

describe('ExportReminder outcomes', () => {
  it('warns that the file holds private repository names and every link', async () => {
    renderReminder('he');

    expect(await screen.findByText(he['export.privacy'])).toBeDefined();
  });

  it('stays after "Export now" while the file is too large to import back, until closed', async () => {
    await createUserStores(getDb()).notes.save(1, TOO_LARGE);
    renderReminder();
    await screen.findByText(en['export.banner.never']);
    exportNow();

    expect(
      await screen.findByText('This export is larger than 32 MB, the most an import reads.', {
        exact: false,
      }),
    ).toBeDefined();
    expect(screen.queryByText(en['export.banner.never'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['export.banner.dismiss'] }));

    expect(screen.queryByText(/larger than 32 MB/u)).toBeNull();
  });

  it('says so when the export time could not be saved', async () => {
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(new Error('quota'));
    renderReminder();
    await screen.findByText(en['export.banner.never']);
    exportNow();

    expect(await screen.findByText(en['export.lastExportNotSaved'])).toBeDefined();
  });

  it('names the collection of a record that cannot be exported', async () => {
    await getDb().tags.put({ id: 'bad', name: '' } as never);
    renderReminder();
    await screen.findByText(en['export.banner.never']);
    exportNow();

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'Some of the tags have an unexpected format, so no export file was made.',
    );
  });

  it('announces the export in a status region that stays after the banner goes', async () => {
    renderReminder();
    await screen.findByText(en['export.banner.never']);
    const status = screen.getByRole('status');
    exportNow();

    await waitFor(() => {
      expect(screen.queryByText(en['export.banner.never'])).toBeNull();
    });
    expect(screen.getByRole('status')).toBe(status);
    expect(plain(status.textContent)).toMatch(/^Exported repo-organizer-export-.+\.json\.$/u);
  });
});
