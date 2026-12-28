import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import type { Link, RepoTag, Tag } from '@/shared/db/types';
import { he } from '@/shared/i18n/he';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { ok } from '@/shared/result';
import { PopupApp } from './PopupApp';
import { storeHebrew } from '../../../tests/support/settings';

// The user's feedback (2026-11-12, on the popup of their own repository's page): "In your library"
// alone was not clear. The popup now says "This repo is already in your library", with its folders
// and tags on one quiet line below, and next to "Edit" a second button unfolds the repository's
// note and links, read-only, in the popup's scrolling middle: the note with its line breaks and in
// the direction of its letters, the links with their title and address, and only an http or https
// address as a link that opens a new tab.

const META = { updatedAt: '2026-11-12T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const ATLAS = 'https://github.com/example-org/atlas';
const isolated = (text: string) => `⁨${text}⁩`;

function tabAt(url: string, source: CapturedTab['source'] = 'tab'): CapturedTab {
  return { url, title: 'A repository', source, stripped: false };
}

function renderPopup(tab: CapturedTab = tabAt(ATLAS)) {
  const openDashboard = vi.fn(() => Promise.resolve());
  const close = vi.fn();
  render(
    <PopupApp
      readTab={() => Promise.resolve(ok(tab))}
      openDashboard={openDashboard}
      close={close}
    />,
  );
  return { openDashboard, close };
}

interface Organized {
  readonly folders?: readonly string[];
  readonly tags?: readonly string[];
  readonly note?: string;
  readonly links?: readonly Pick<Link, 'url' | 'title'>[];
}

/** The user data of repository 1, written straight into the database as the dashboard saved it. */
async function organize(organized: Organized): Promise<void> {
  const db = getDb();
  const folders = organized.folders ?? [];
  const tags = organized.tags ?? [];
  const folderId = (index: number) => `f-${String(index)}`;
  const tagId = (index: number) => `t-${String(index)}`;
  await db.folders.bulkPut(folders.map((name, index) => folderFixture(folderId(index), { name })));
  await db.folderItems.bulkPut(folders.map((_, index) => folderItemFixture(folderId(index), 1)));
  await db.tags.bulkPut(
    tags.map((name, index): Tag => ({
      id: tagId(index),
      name,
      normalized: name.toLowerCase(),
      color: null,
      ...META,
    })),
  );
  await db.repoTags.bulkPut(
    tags.map((_, index): RepoTag => ({
      repoId: 1,
      tagId: tagId(index),
      origin: 'manual',
      ...META,
    })),
  );
  if (organized.note !== undefined) {
    await db.notes.put({ repoId: 1, body: organized.note, ...META });
  }
  await db.links.bulkPut(
    (organized.links ?? []).map((link, index): Link => ({
      id: `l-${String(index)}`,
      repoId: 1,
      folderId: null,
      ...link,
      position: 1024 * (index + 1),
      createdAt: META.updatedAt,
      ...META,
    })),
  );
}

const repoSection = (name: string = he['popup.repo.title']) =>
  screen.findByRole('region', { name });

/** The quiet line of the folders and tags, once the section shows. */
async function summaryLine(section: HTMLElement): Promise<HTMLElement | null> {
  await within(section).findByText(he['popup.repo.inLibrary']);
  return section.querySelector<HTMLElement>('p[title]');
}

/** The button that unfolds the note and the links, and the part it names. */
async function notesToggle(): Promise<{ toggle: HTMLElement; panel: () => HTMLElement | null }> {
  const section = await repoSection();
  const toggle = await within(section).findByRole('button', { name: he['popup.repo.notesLinks'] });
  const panel = () => document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  return { toggle, panel };
}

beforeEach(async () => {
  fakeBrowser.reset();
  await storeHebrew();
  const db = getDb();
  const tables = [db.repos, db.savedRepos, db.folders, db.folderItems, db.tags, db.repoTags];
  await Promise.all([...tables, db.notes, db.links].map((table) => table.clear()));
  await createRepoStore(db).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
  document.head.replaceChildren(document.createElement('title'));
});

describe('the popup on a repository of the library', () => {
  it('says it is already saved, with its folders and tags on one quiet line', async () => {
    await organize({ folders: ['Research'], tags: ['agents', 'self-hosted'], note: 'A note.' });
    renderPopup();

    const section = await repoSection();
    const line = await summaryLine(section);
    expect(line?.textContent).toBe('תיקייה: Research תגים: agents, self-hosted');
    expect(Array.from(line?.querySelectorAll('bdi') ?? [], (name) => name.textContent)).toEqual([
      'Research',
      'agents',
      'self-hosted',
    ]);
    expect(line?.getAttribute('title')).toBe(
      `תיקייה: ${isolated('Research')}\nתגים: ${isolated('agents')}, ${isolated('self-hosted')}`,
    );
    expect(line?.classList.contains('truncate')).toBe(true);
    expect(within(section).getByRole('button', { name: he['popup.repo.edit'] })).toBeDefined();
  });

  it('says the folders alone when the repository has no tag', async () => {
    await organize({ folders: ['Research', 'Tools'], note: 'A note.' });
    renderPopup();

    const line = await summaryLine(await repoSection());
    expect(line?.textContent).toBe('תיקיות: Research, Tools');
  });

  it('leaves the line out without a folder and a tag', async () => {
    await organize({ note: 'A note.', links: [{ url: 'https://example.com/', title: 'Home' }] });
    renderPopup();

    expect(await summaryLine(await repoSection())).toBeNull();
  });

  it('calls the state of a right-clicked link the linked repo’s', async () => {
    renderPopup(tabAt(ATLAS, 'pending'));

    const section = await repoSection(he['popup.repo.titleLinked']);
    expect(await within(section).findByText(he['popup.repo.inLibraryLinked'])).toBeDefined();
    expect(within(section).queryByText(he['popup.repo.inLibrary'])).toBeNull();
  });

  it('unfolds the note and the links read-only, and keeps the focus on its button', async () => {
    const note = 'שורה ראשונה על example-org/atlas\nושורה שנייה';
    await organize({
      note,
      links: [
        { url: 'https://example.com/design', title: 'Design doc' },
        { url: 'http://example.com/old', title: 'מסמך ישן' },
        { url: 'ftp://example.com/mirror', title: 'FTP mirror' },
      ],
    });
    renderPopup();
    const { toggle, panel } = await notesToggle();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel()?.hidden).toBe(true);

    toggle.focus();
    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const shown = panel();
    if (shown === null) {
      throw new Error('The toggle names no part.');
    }
    expect(shown.hidden).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(within(shown).getByRole('heading', { name: he['details.note'] })).toBeDefined();
    const body = shown.querySelector('p[dir]');
    expect(body?.textContent).toBe(note);
    expect(body?.getAttribute('dir')).toBe('rtl');
    expect(body?.classList.contains('whitespace-pre-wrap')).toBe(true);

    const design = await within(shown).findByRole('link', { name: /Design doc/u });
    expect(design.getAttribute('href')).toBe('https://example.com/design');
    expect(design.getAttribute('target')).toBe('_blank');
    expect(design.getAttribute('rel')).toBe('noopener noreferrer');
    expect(design.textContent).toContain('https://example.com/design');
    const old = within(shown).getByRole('link', { name: /מסמך ישן/u });
    expect(old.getAttribute('href')).toBe('http://example.com/old');
    expect(within(shown).getByText('FTP mirror').closest('a')).toBeNull();
    expect(within(shown).getByText('ftp://example.com/mirror')).toBeDefined();
    expect(within(shown).getAllByRole('link')).toHaveLength(2);
  });

  it('folds them again, in the scrolling middle of the popup, with the focus kept', async () => {
    await organize({ note: 'A note on atlas.' });
    renderPopup();
    const { toggle, panel } = await notesToggle();
    toggle.focus();
    fireEvent.click(toggle);

    const dialog = screen.getByRole('dialog', { name: he['capture.dialog'] });
    expect(dialog.querySelector('.overflow-y-auto')?.contains(panel())).toBe(true);
    expect(panel()?.querySelector('p[dir]')?.getAttribute('dir')).toBe('ltr');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel()?.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
  });

  it('says when the repository has no note and no links yet', async () => {
    renderPopup();
    const { toggle, panel } = await notesToggle();
    fireEvent.click(toggle);

    const shown = panel();
    if (shown === null) {
      throw new Error('The toggle names no part.');
    }
    expect(within(shown).getByText(he['popup.repo.noNote'])).toBeDefined();
    expect(await within(shown).findByText(he['popup.repo.noLinks'])).toBeDefined();
    expect(within(shown).queryByRole('link')).toBeNull();
  });

  // Code review P-L8: whatever got such an address stored (an old export, a hand-edited file),
  // a script address or one with credentials stays text in the popup, never a link.
  it('keeps a stored javascript: address and one with credentials as text', async () => {
    await organize({
      links: [
        { url: 'javascript:alert(1)', title: 'Script' },
        { url: 'https://github.com@evil.example/', title: 'Credentials' },
      ],
    });
    renderPopup();
    const { toggle, panel } = await notesToggle();
    fireEvent.click(toggle);

    const shown = panel();
    if (shown === null) {
      throw new Error('The toggle names no part.');
    }
    expect(await within(shown).findByText('Script')).toBeDefined();
    expect(within(shown).getByText('javascript:alert(1)').closest('a')).toBeNull();
    expect(within(shown).getByText('Credentials').closest('a')).toBeNull();
    expect(within(shown).queryByRole('link')).toBeNull();
  });
});
