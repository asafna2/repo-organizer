import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  heading,
  named,
  renameButton,
  renderAt,
  resetLibrary,
  showTag,
  tagged,
} from '../../../tests/support/tag-rename';
import { plain } from '../../../tests/support/ui';
import { clearHeadLine, setHeadLine, updateHeadLine, type ImportedLine } from './head-lines';

// D66: "Export" sits beside "Rename" under the head of a tag's view. It opens the export form
// (which asks GitHub first: without a token it says so and makes no file), the rename field and
// the form never show together, and the head's line says what an export or an import did.

beforeEach(resetLibrary);

const exportButton = () => screen.getByRole('button', { name: 'Export' });
const exportForm = () => screen.queryByRole('form', { name: named('Export AI Game Studio') });

async function tagView(): Promise<string> {
  const id = await tagged('AI Game Studio', [1, 2]);
  renderAt(`#/?tags=${id}`);
  await heading('Tag: AI Game Studio');
  return id;
}

describe('Export in the head of a tag (D66)', () => {
  it('opens the export form beside Rename, never both', async () => {
    await tagView();

    fireEvent.click(exportButton());

    expect(exportButton().getAttribute('aria-expanded')).toBe('true');
    expect(exportForm()).not.toBeNull();
    expect(plain((await screen.findByRole('alert')).textContent)).toContain(
      'Connect a GitHub token first.',
    );
    fireEvent.click(renameButton());
    expect(exportForm()).toBeNull();
    expect(exportButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the form on Escape and gives the focus back to Export', async () => {
    await tagView();
    fireEvent.click(exportButton());

    const form = exportForm();
    if (form === null) {
      throw new Error('no export form');
    }
    fireEvent.keyDown(within(form).getByRole('button', { name: 'Cancel' }), { key: 'Escape' });

    expect(exportForm()).toBeNull();
    expect(document.activeElement).toBe(exportButton());
  });

  it('says what an export did in the line of the head, until Rename is pressed', async () => {
    const id = await tagView();
    const saved = {
      fileName: 'repo-organizer-tag-ai-game-studio.json',
      ...{ repos: 2, notes: 1, links: 0, privates: 1, missing: 0 },
    };

    act(() => {
      setHeadLine(id, { kind: 'exported', saved });
    });

    const line = plain(
      screen.getByText(/Saved to your downloads/u).closest('[role="status"]')?.textContent,
    );
    expect(line).toBe(
      'Saved to your downloads: repo-organizer-tag-ai-game-studio.json' +
        '2 repositories, 1 note, 0 links. The private repository stayed out.',
    );
    fireEvent.click(renameButton());
    expect(screen.queryByText(/Saved to your downloads/u)).toBeNull();
    clearHeadLine(id);
  });
});

describe('the head of a tag after the review (2026-12-30)', () => {
  it('closes the export form when another tag is shown', async () => {
    await tagView();
    const other = await tagged('Game tools', [3]);
    fireEvent.click(exportButton());
    expect(exportForm()).not.toBeNull();

    showTag(other);

    await heading('Tag: Game tools');
    expect(exportForm()).toBeNull();
    expect(screen.queryByRole('form', { name: named('Export Game tools') })).toBeNull();
    expect(exportButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the name of a tag an import just made, then the line alone once undone', () => {
    renderAt('#/?tags=tag-new');
    const record = {
      tagId: 'tag-new',
      createdTag: true,
      saved: [],
      tagged: [],
      notes: [],
      links: [],
    };
    const line: ImportedLine = {
      ...{ kind: 'imported', tagName: 'AI Game Studio', repos: 2, fresh: 1, notes: 1, links: 0 },
      ...{ record, undo: 'none' },
    };
    let seq = 0;
    act(() => {
      seq = setHeadLine('tag-new', line);
    });

    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe(
      'Tag: AI Game Studio',
    );
    expect(screen.queryByText(/It was deleted/u)).toBeNull();
    act(() => {
      updateHeadLine(seq, { ...line, undo: { failed: 0, keptNotes: 0, tagKept: false } });
    });

    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe(
      'This tag no longer exists',
    );
    expect(screen.queryByText(/It was deleted/u)).toBeNull();
    expect(screen.getByText('The import was undone.')).toBeTruthy();
    clearHeadLine('tag-new');
  });
});
