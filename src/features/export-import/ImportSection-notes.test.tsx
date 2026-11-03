import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportFileFixture, linkFixture } from '../../../tests/fixtures/export-file';
import { folderFixture } from '../../../tests/fixtures/folders';
import { APP_VERSION } from '../../../tests/support/export-import';
import { renderIn } from '../../../tests/support/ui';
import { userDataTables } from '@/features/export-import/user-data-snapshot';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { createTranslator } from '@/shared/i18n/translate';
import { ImportSection } from './ImportSection';

// Phase 4 review L1: the folders the tree repair moves or renames are said before the import (PRD
// R25). Review M5: so are the repositories and folders left with more than 50 links.

beforeEach(async () => {
  const db = getDb();
  await Promise.all([...userDataTables(db), db.repos, db.backups].map((table) => table.clear()));
});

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
    renderIn('en', <ImportSection db={getDb()} appVersion={APP_VERSION} />);
    fireEvent.change(screen.getByLabelText(en['import.file']), {
      target: { files: [new File([text], 'backup.json', { type: 'application/json' })] },
    });

    expect(await screen.findByText(t('import.preview.treeRepairs', { count: 1 }))).toBeDefined();
    expect(screen.getByText(t('import.preview.crowdedLinks', { count: 1, max: 50 }))).toBeDefined();
  });

  it('says neither when the import repairs nothing and no owner passes 50 links', async () => {
    renderIn('en', <ImportSection db={getDb()} appVersion={APP_VERSION} />);
    const text = JSON.stringify(exportFileFixture());
    fireEvent.change(screen.getByLabelText(en['import.file']), {
      target: { files: [new File([text], 'backup.json', { type: 'application/json' })] },
    });

    expect(await screen.findByRole('heading', { name: en['import.preview'] })).toBeDefined();
    expect(screen.queryByText(/folder tree valid/u)).toBeNull();
    expect(screen.queryByText(/more than 50 links/u)).toBeNull();
  });
});
