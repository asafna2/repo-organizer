import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';

// T4.08, FR-07, D19: the triage queue at #/unsorted holds every unsorted repository from all
// sources. From the keyboard alone: t focuses the tag field, f the folder tree, j and k move,
// s skips for this session (nothing is stored), o opens the repository on GitHub. One tag or one
// folder takes a repository out of the queue and the next one comes up; the progress counts
// what this session sorted.
const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderAt(hash: string) {
  window.history.replaceState(null, '', hash);
  return renderIn(
    'en',
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
}

function press(key: string): void {
  fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

function current(): string {
  const card = screen.getByRole('article');
  return plain(within(card).getByRole('heading', { level: 2 }).textContent);
}

// Each step writes to IndexedDB and waits for the live read, which a full parallel run slows.
const STEP_WAIT = { timeout: 5000 };

async function currentIs(name: string): Promise<void> {
  await waitFor(() => {
    expect(current()).toBe(name);
  }, STEP_WAIT);
}

// Code review L11 (round 3): `t` and `f` focus a field and a tree item of the current card when
// they are pressed, and a loaded machine may render the card's parts later than the last check:
// both helpers wait until the part is there, press, then wait for the focus.
async function tagCurrent(tag: string): Promise<void> {
  const field = await screen.findByRole('combobox', { name: en['tags.picker.label'] });
  press('t');
  await waitFor(() => {
    expect(document.activeElement).toBe(field);
  });
  fireEvent.change(field, { target: { value: tag } });
  fireEvent.keyDown(field, { key: 'Enter' });
}

async function fileCurrent(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelector('[role="treeitem"][tabindex="0"]')).not.toBeNull();
  });
  press('f');
  const item = await waitFor(() => {
    const active = document.activeElement;
    expect(active?.getAttribute('role')).toBe('treeitem');
    return active;
  });
  fireEvent.keyDown(item ?? document.body, { key: ' ' });
}

let research = '';

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.folders, db.folderItems, db.savedRepos, db.followUps].map(
      (table) => table.clear(),
    ),
  );
  await createRepoStore(db).putMany(
    Array.from({ length: 12 }, (_, index) => storedRepo(index + 1)),
  );
  const stores = createUserStores(db);
  const folder = await stores.folders.create({ name: 'Research' });
  research = folder.success ? folder.data.id : '';
  await stores.folderItems.add(research, 11);
  const tag = await stores.tags.ensure('kept');
  await stores.repoTags.add(12, tag.success ? tag.data.id : '');
});

describe('UnsortedQueue', () => {
  it(
    'triages 10 repositories from the keyboard alone, and stores no skip',
    { timeout: 30_000 },
    async () => {
      renderAt('#/unsorted');
      expect(
        await screen.findByRole('heading', { level: 1, name: en['triage.title'] }),
      ).toBeDefined();
      await currentIs('example-user/repo-1');
      expect(plain(screen.getByText(/in the queue$/u).textContent)).toBe('1 of 10 in the queue');

      press('j');
      await currentIs('example-user/repo-2');
      press('k');
      await currentIs('example-user/repo-1');

      await tagCurrent('maps');
      await currentIs('example-user/repo-2');
      await fileCurrent();
      await currentIs('example-user/repo-3');
      press('s');
      await currentIs('example-user/repo-4');
      for (const repo of [4, 5, 6, 7, 8, 9, 10]) {
        if (repo % 2 === 0) {
          await tagCurrent('maps');
        } else {
          await fileCurrent();
        }
        if (repo < 10) {
          await currentIs(`example-user/repo-${String(repo + 1)}`);
        }
      }

      expect(await screen.findByRole('heading', { level: 2, name: en['triage.done.title'] }));
      expect(plain(screen.getByText(/^[0-9]+ of [0-9]+ sorted$/u).textContent)).toBe(
        '9 of 10 sorted',
      );
      const progress = screen.getByRole('progressbar', { name: en['triage.progressLabel'] });
      expect(progress.getAttribute('aria-valuenow')).toBe('9');
      expect(progress.getAttribute('aria-valuemax')).toBe('10');
      const db = getDb();
      const tagged = (await db.repoTags.toArray()).filter(isLive).map((row) => row.repoId);
      const filed = (await db.folderItems.toArray()).filter(isLive).map((row) => row.repoId);
      expect([...tagged, ...filed].toSorted((a, b) => a - b)).toEqual([
        1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      ]);
      expect(await fakeBrowser.storage.local.get(null)).toEqual({});

      fireEvent.click(screen.getByRole('button', { name: en['triage.startOver'] }));
      await currentIs('example-user/repo-3');
    },
  );

  it(
    'moves with the physical J and K keys under the Hebrew layout (review H1)',
    {
      timeout: 15_000,
    },
    async () => {
      renderAt('#/unsorted');
      await currentIs('example-user/repo-1');

      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ח', code: 'KeyJ' });
      await currentIs('example-user/repo-2');
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ל', code: 'KeyK' });
      await currentIs('example-user/repo-1');
    },
  );

  it('does not act on letters typed in the tag field', async () => {
    renderAt('#/unsorted');
    await currentIs('example-user/repo-1');
    press('t');
    const field = screen.getByRole('combobox', { name: en['tags.picker.label'] });

    fireEvent.keyDown(field, { key: 's' });
    fireEvent.keyDown(field, { key: 'j' });
    expect(current()).toBe('example-user/repo-1');
  });

  it('opens the repository on GitHub in a new tab with o', async () => {
    const open = vi.fn();
    vi.stubGlobal('open', open);
    renderAt('#/unsorted');
    await currentIs('example-user/repo-1');

    press('o');
    expect(open).toHaveBeenCalledWith(
      'https://github.com/example-user/repo-1',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('goes back to the library, and starts from the unsorted view', async () => {
    renderAt('#/?unsorted=1');
    fireEvent.click(await screen.findByRole('button', { name: en['triage.start'] }));
    expect(window.location.hash).toBe('#/unsorted');
    await currentIs('example-user/repo-1');

    fireEvent.click(screen.getByRole('button', { name: en['triage.back'] }));
    expect(window.location.hash).toBe('#/');
  });
});

// T5.07 (Triage.dc.html): `d` opens the follow-up picker for the current repository, by the
// character in a Latin layout and by the physical key in another one (Hebrew types a gimel). The
// queue's keys rest while the picker is open; a follow-up date does not sort a repository, so it
// stays current. The legend lists the key after `f`.
describe('UnsortedQueue: the follow-up key', () => {
  it('opens the follow-up picker for the current repository with d', async () => {
    renderAt('#/unsorted');
    await currentIs('example-user/repo-1');
    const legend = screen.getByText(en['triage.keys']).parentElement;
    expect(plain(legend?.textContent)).toContain(
      `f${en['triage.key.folder']}d${en['triage.key.followUp']}`,
    );

    press('d');
    const dialog = await screen.findByRole('dialog', { name: /example-user\/repo-1/u });
    const inWeek = within(dialog).getByRole('button', { name: en['followUps.pick.inWeek'] });
    fireEvent.keyDown(inWeek, { key: 'j' });
    expect(current()).toBe('example-user/repo-1');
    fireEvent.click(inWeek);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect((await getDb().followUps.get(1))?.status).toBe('open');
    expect(current()).toBe('example-user/repo-1');
  });

  it('takes the D key of a Hebrew layout, and closes on Escape', async () => {
    renderAt('#/unsorted');
    await currentIs('example-user/repo-1');

    fireEvent.keyDown(document.body, { key: 'ג', code: 'KeyD' });
    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await getDb().followUps.count()).toBe(0);
  });

  it('does not open the picker for d typed in the tag field', async () => {
    renderAt('#/unsorted');
    await currentIs('example-user/repo-1');
    press('t');

    fireEvent.keyDown(screen.getByRole('combobox', { name: en['tags.picker.label'] }), {
      key: 'd',
    });

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
