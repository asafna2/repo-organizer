import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import type { ImportPreviewView } from '@/shared/messaging/protocol-owners';
import { ImportPreview, type ImportPreviewProps } from './ImportPreview';

// T7.22, T7.23 (FR-19, OrgImport.dc.html "Before saving", PRD 3.8): the preview of an owner import
// says, before anything is written, how many will be starred and saved, how many are already in
// the library or saved instead of starred, which folder is created or reused, and when the last
// star should be written in the shared budget. Only the lines with something to say are shown.

const NOW = Date.parse('2026-11-04T10:00:00Z');

function preview(fields: Partial<ImportPreviewView> = {}): ImportPreviewView {
  return {
    counts: { star: 0, save: 0, skipped: 0, downgraded: 0 },
    createFolders: [],
    reuseFolder: null,
    canWriteStars: true,
    estimatedDoneAt: null,
    ...fields,
  };
}

function renderPreview(fields: Partial<ImportPreviewProps> = {}, locale: Locale = 'en') {
  const props: ImportPreviewProps = {
    preview: preview(),
    count: 1,
    now: NOW,
    busy: false,
    onConfirm: vi.fn(),
    onBack: vi.fn(),
    ...fields,
  };
  renderIn(locale, <ImportPreview {...props} />);
  return props;
}

function lines(): readonly string[] {
  return screen.getAllByRole('listitem').map((item) => plain(item.textContent));
}

describe('ImportPreview', () => {
  it('names every count, the folder it creates, and when the last star is written', () => {
    renderPreview({
      count: 9,
      preview: preview({
        counts: { star: 3, save: 4, skipped: 1, downgraded: 1 },
        createFolders: ['example-team'],
        estimatedDoneAt: '2026-11-04T10:08:00.000Z',
      }),
    });

    expect(lines()).toEqual([
      '3 repos will be starred on GitHub.',
      '4 repos will be saved only in the extension.',
      'One is already in your library and stays as it is.',
      'One is saved instead of starred: this token cannot star.',
      'A new folder is created: example-team.',
      'The last star should be written in 8 minutes.',
    ]);
    expect(screen.getByRole('button', { name: 'Import 9 repos' })).toBeTruthy();
  });

  it('leaves out the counts of nothing, and says when no folder is created', () => {
    renderPreview({
      preview: preview({ counts: { star: 0, save: 2, skipped: 0, downgraded: 0 } }),
    });

    expect(lines()).toEqual([
      '2 repos will be saved only in the extension.',
      en['ownerImport.preview.noFolder'],
    ]);
  });

  // The user's question (2026-11-12): a top-level folder of the owner's name is reused, never
  // doubled (D47), and the preview says so instead of "No folder is created".
  it('says the repos are added to the existing folder of that name', () => {
    renderPreview({
      preview: preview({
        counts: { star: 0, save: 2, skipped: 0, downgraded: 0 },
        reuseFolder: 'example-team',
      }),
    });

    expect(lines()).toEqual([
      '2 repos will be saved only in the extension.',
      'They are added to your existing folder: example-team.',
    ]);
  });

  it('says it in Hebrew too', () => {
    renderPreview(
      {
        preview: preview({
          counts: { star: 0, save: 1, skipped: 0, downgraded: 0 },
          reuseFolder: 'example-team',
        }),
      },
      'he',
    );

    expect(lines()).toContain('הם יתווספו לתיקייה הקיימת: example-team.');
  });

  it('confirms, or goes back to the choice', () => {
    const props = renderPreview();
    fireEvent.click(screen.getByRole('button', { name: 'Import one repo' }));
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.back'] }));

    expect(props.onConfirm).toHaveBeenCalledOnce();
    expect(props.onBack).toHaveBeenCalledOnce();
  });

  it('disables the confirmation while busy', () => {
    renderPreview({ busy: true });

    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Import one repo' });
    expect(confirm.disabled).toBe(true);
  });
});
