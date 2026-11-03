import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { APP_VERSION, seedExportableData, userTables } from '../../../tests/support/export-import';
import { plain, renderIn } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { fixedClock } from '@/shared/time/clock';
import { exportUserData, serializeExportFile } from './export';
import { ExportImportPanel } from './ExportImportPanel';
import { LAST_EXPORT_KEY } from './last-export';

// T3.13, FR-05: the export downloads every user record as a JSON file and remembers when; the
// import reads a chosen file (its size first), shows what a merge or a replace would do, imports
// on confirmation with a backup, and can be undone. A refused file shows why and changes nothing.

const NOW = Date.parse('2026-11-03T10:00:00.000Z');
const FILE_NAME = 'repo-organizer-export-2026-11-03.json';

class BigFile extends File {
  override get size(): number {
    return 33 * 1024 * 1024;
  }
}

async function clearUserData(): Promise<void> {
  const db = getDb();
  await Promise.all(
    [
      db.repos,
      db.tags,
      db.repoTags,
      db.notes,
      db.links,
      db.savedRepos,
      db.importBatches,
      db.backups,
    ].map((table) => table.clear()),
  );
}

async function exportedText(): Promise<string> {
  const file = await exportUserData(getDb(), { appVersion: APP_VERSION, clock: fixedClock(NOW) });
  if (!file.success) {
    throw new Error('the export failed');
  }
  return serializeExportFile(file.data);
}

function renderPanel(
  download = vi.fn<(fileName: string, text: string) => void>(),
  locale: 'en' | 'he' = 'en',
) {
  renderIn(
    locale,
    <ExportImportPanel
      db={getDb()}
      appVersion={APP_VERSION}
      download={download}
      clock={fixedClock(NOW)}
    />,
  );
  return download;
}

function choose(file: File): void {
  fireEvent.change(screen.getByLabelText(en['import.file']), { target: { files: [file] } });
}

beforeEach(async () => {
  await clearUserData();
});

describe('ExportImportPanel: export', () => {
  it('downloads every user record as a JSON file and remembers when', async () => {
    await seedExportableData(getDb());
    const download = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: en['export.action'] }));

    await waitFor(() => {
      expect(download).toHaveBeenCalledTimes(1);
    });
    const [name, text] = download.mock.calls[0] ?? [];
    expect(name).toBe(FILE_NAME);
    expect(text).toBe(await exportedText());
    await waitFor(async () => {
      expect((await fakeBrowser.storage.local.get(LAST_EXPORT_KEY))[LAST_EXPORT_KEY]).toBe(
        new Date(NOW).toISOString(),
      );
    });
    // The export and the import each keep a status region on the page (review M4).
    const statuses = screen.getAllByRole('status').map((status) => plain(status.textContent));
    expect(statuses).toContain(`Exported ${FILE_NAME}.`);
  });

  // Review M2 (PRD 3.10, R24): the warning sits with the Export button.
  it('warns that the file holds private repository names and every link', () => {
    renderPanel();

    expect(screen.getByText(en['export.privacy'])).toBeDefined();
  });

  // Review M6: the export time that could not be saved is said, not hidden.
  it('says so when the export time could not be saved', async () => {
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(new Error('quota'));
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: en['export.action'] }));

    expect(await screen.findByText(en['export.lastExportNotSaved'])).toBeDefined();
  });
});

describe('ExportImportPanel: import', () => {
  it('previews a merge, imports it on confirmation, and undoes it', async () => {
    await seedExportableData(getDb());
    const text = await exportedText();
    const before = await userTables(getDb());
    await clearUserData();
    renderPanel();
    choose(new File([text], FILE_NAME, { type: 'application/json' }));

    expect(await screen.findByText(en['import.preview'])).toBeDefined();
    expect(plain(screen.getByText(/^.?tags.?:/u).textContent)).toBe(
      'tags: 2 new, 0 updated, 0 unchanged',
    );
    expect((await userTables(getDb())).tags).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: en['import.confirm'] }));
    expect(await screen.findByText(en['import.done'])).toBeDefined();
    expect(await userTables(getDb())).toEqual(before);

    fireEvent.click(screen.getByRole('button', { name: en['import.undo'] }));
    expect(await screen.findByText(en['import.undone'])).toBeDefined();
    expect((await userTables(getDb())).tags).toEqual([]);
  });

  it('shows what a replace removes, with a warning', async () => {
    await seedExportableData(getDb());
    const text = await exportedText();
    await clearUserData();
    await seedExportableData(getDb(), 'local');
    renderPanel();
    fireEvent.click(screen.getByRole('radio', { name: en['import.mode.replace'] }));
    choose(new File([text], FILE_NAME, { type: 'application/json' }));

    expect(plain((await screen.findByText(/^.?tags.?:/u)).textContent)).toBe(
      'tags: 2 new, 0 updated, 0 unchanged, 2 removed',
    );
    expect(screen.getByText(en['import.replaceWarning'])).toBeDefined();
  });

  it('refuses a file that is not JSON and changes nothing', async () => {
    await seedExportableData(getDb());
    const before = await userTables(getDb());
    renderPanel();
    choose(new File(['not json'], 'notes.json', { type: 'application/json' }));

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.import.notJson']);
    expect(screen.queryByRole('button', { name: en['import.confirm'] })).toBeNull();
    expect(await userTables(getDb())).toEqual(before);
  });

  it('refuses a file over the size limit without reading it', async () => {
    renderPanel();
    const file = new BigFile(['{}'], 'big.json', { type: 'application/json' });
    const read = vi.spyOn(file, 'text');
    choose(file);

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'The file is larger than 32 MB, so it was not imported. Nothing was changed.',
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('works in Hebrew', () => {
    renderPanel(vi.fn(), 'he');

    expect(screen.getByRole('heading', { name: he['export.title'] })).toBeDefined();
    expect(screen.getByRole('button', { name: he['export.action'] })).toBeDefined();
    expect(screen.getByRole('radio', { name: he['import.mode.merge'] })).toHaveProperty(
      'checked',
      true,
    );
  });
});
