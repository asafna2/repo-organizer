import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportFileFixture, linkFixture } from '../../../tests/fixtures/export-file';
import { folderFixture } from '../../../tests/fixtures/folders';
import { APP_VERSION } from '../../../tests/support/export-import';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { createTranslator } from '@/shared/i18n/translate';
import { ImportSection } from './ImportSection';

// Review M1: the preview always shows the mode Confirm runs, also when the mode changes while a
// file is read or previewed, and only the last file chosen is previewed. Review M3: the focus
// moves to the next step (the new file field, the preview, the outcome). Review M4: the outcome
// is announced by a status region that stays on the page. Review L10: the replace warning
// describes the Replace choice.

/** A file whose text arrives only when `release` is called. */
class SlowFile extends File {
  readonly gate = Promise.withResolvers<undefined>();

  release(): void {
    this.gate.resolve(undefined);
  }

  override async text(): Promise<string> {
    await this.gate.promise;
    return super.text();
  }
}

function contents(appVersion: string): string {
  return JSON.stringify(exportFileFixture({ appVersion }));
}

function fileOf(appVersion: string): File {
  return new File([contents(appVersion)], 'backup.json', { type: 'application/json' });
}

function slowFileOf(appVersion: string): SlowFile {
  return new SlowFile([contents(appVersion)], 'backup.json', { type: 'application/json' });
}

function fileField(): HTMLElement {
  return screen.getByLabelText(en['import.file']);
}

function choose(file: File): void {
  fireEvent.change(fileField(), { target: { files: [file] } });
}

function radio(mode: 'merge' | 'replace'): HTMLElement {
  const name = mode === 'merge' ? en['import.mode.merge'] : en['import.mode.replace'];
  return screen.getByRole('radio', { name });
}

function confirmButton(): HTMLElement {
  return screen.getByRole('button', { name: en['import.confirm'] });
}

/** The preview line of the tags (the collection label right before the colon). */
async function tagsRow(): Promise<string> {
  return plain((await screen.findByText(/^.?tags.?:/u)).textContent);
}

function renderSection() {
  return renderIn('en', <ImportSection db={getDb()} appVersion={APP_VERSION} />);
}

async function liveTagNames(): Promise<readonly string[]> {
  return (await createUserStores(getDb()).tags.list()).map((tag) => tag.name).toSorted();
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.notes, db.links, db.savedRepos, db.importBatches]
      .concat([db.folders, db.folderItems])
      .map((table) => table.clear()),
  );
  await db.backups.clear();
  await createUserStores(db).tags.create('local-only');
});

describe('ImportSection: the mode of the preview', () => {
  it('previews and imports in the mode chosen while the file was still being read', async () => {
    renderSection();
    const file = slowFileOf('1.2.3');
    choose(file);
    fireEvent.click(radio('replace'));
    file.release();

    expect(await tagsRow()).toBe('tags: 2 new, 0 updated, 0 unchanged, 1 removed');
    fireEvent.click(confirmButton());

    expect(await screen.findByText(en['import.done'])).toBeDefined();
    expect(await liveTagNames()).toEqual(['Research', 'כלים']);
  });

  it('previews again after a switch, with Confirm off until the new preview is in', async () => {
    renderSection();
    choose(fileOf('1.2.3'));
    expect(await tagsRow()).toBe('tags: 2 new, 0 updated, 0 unchanged');

    fireEvent.click(radio('replace'));

    expect(confirmButton()).toHaveProperty('disabled', true);
    await waitFor(async () => {
      expect(await tagsRow()).toBe('tags: 2 new, 0 updated, 0 unchanged, 1 removed');
    });
    expect(confirmButton()).toHaveProperty('disabled', false);
    fireEvent.click(radio('merge'));
    await waitFor(async () => {
      expect(await tagsRow()).toBe('tags: 2 new, 0 updated, 0 unchanged');
    });
    fireEvent.click(confirmButton());
    expect(await screen.findByText(en['import.done'])).toBeDefined();
    expect(await liveTagNames()).toEqual(['Research', 'local-only', 'כלים']);
  });

  it('shows only the preview of the last file chosen', async () => {
    renderSection();
    const first = slowFileOf('1.0.0');
    choose(first);
    choose(fileOf('2.0.0'));
    expect(await screen.findByText(/version .?2\.0\.0/u)).toBeDefined();

    first.release();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });

    expect(screen.queryByText(/version .?1\.0\.0/u)).toBeNull();
    expect(screen.getByText(/version .?2\.0\.0/u)).toBeDefined();
  });
});

describe('ImportSection: focus, announcements and the warning', () => {
  it('moves the focus to the new file field, then to the preview, then to the outcome', async () => {
    renderSection();
    const file = slowFileOf('1.2.3');
    choose(file);
    expect(document.activeElement).toBe(fileField());

    file.release();
    const heading = await screen.findByRole('heading', { name: en['import.preview'] });
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });

    const status = screen.getByRole('status');
    fireEvent.click(confirmButton());
    await screen.findByText(en['import.done']);
    expect(screen.getByRole('status')).toBe(status);
    expect(document.activeElement).toBe(status);

    fireEvent.click(screen.getByRole('button', { name: en['import.undo'] }));
    await waitFor(() => {
      expect(plain(status.textContent)).toBe(en['import.undone']);
    });
    expect(document.activeElement).toBe(status);
  });

  it('gives the focus back to the file field after Cancel', async () => {
    renderSection();
    choose(fileOf('1.2.3'));
    await tagsRow();
    fireEvent.click(screen.getByRole('button', { name: en['import.cancel'] }));

    expect(document.activeElement).toBe(fileField());
  });

  it('describes the Replace choice with its warning', () => {
    renderSection();
    fireEvent.click(radio('replace'));

    const id = radio('replace').getAttribute('aria-describedby') ?? '';
    expect(plain(document.getElementById(id)?.textContent)).toBe(en['import.replaceWarning']);
  });
});

// Phase 4 review L1: the folders the tree repair moves or renames are said before the import (PRD
// R25). Review M5: so are the repositories and folders left with more than 50 links.
describe('ImportSection: what else the preview says', () => {
  it('says how many folders the tree repair changes and how many owners pass 50 links', async () => {
    const t = createTranslator('en');
    const older = { updatedAt: '2026-10-01T10:00:00.000Z' };
    await getDb().folders.bulkPut([
      folderFixture('x', older),
      folderFixture('y', { parentId: 'x', updatedAt: '2026-10-20T10:00:00.000Z' }),
    ]);
    const links = Array.from({ length: 51 }, (_, index) =>
      linkFixture({ id: `link-${String(index)}`, url: `https://example.com/${String(index)}` }),
    );
    const folders = [folderFixture('x', { parentId: 'y' }), folderFixture('y', older)];
    const text = JSON.stringify(exportFileFixture({ folders, links }));
    renderSection();
    choose(new File([text], 'backup.json', { type: 'application/json' }));

    expect(await screen.findByText(t('import.preview.treeRepairs', { count: 1 }))).toBeDefined();
    expect(screen.getByText(t('import.preview.crowdedLinks', { count: 1, max: 50 }))).toBeDefined();
  });
});
