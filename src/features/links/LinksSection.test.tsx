import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { LinkStore } from './link-store';
import { LinksSection } from './LinksSection';

// T3.18, FR-17: the links of a repository in its details. Everything works from the keyboard:
// add (URL and an optional title), edit a title, move up and down, remove. The kind follows the
// hostname while the URL is typed; a forbidden URL shows an error and is never saved. Each link
// opens in a new tab without an opener, and its title keeps its own direction.

let store: LinkStore;

async function titlesOf(repoId: number): Promise<readonly string[]> {
  return (await store.listByOwner({ repoId })).map((link) => link.title);
}

async function seed(...links: readonly { url: string; title?: string }[]): Promise<void> {
  for (const link of links) {
    await store.add({ repoId: 1 }, link);
  }
}

function renderSection(locale: 'en' | 'he' = 'en') {
  return renderIn(locale, <LinksSection repoId={1} store={store} />);
}

function urlField(name: string = en['links.url']): HTMLElement {
  return screen.getByRole('textbox', { name });
}

function titleField(name: string = en['links.title']): HTMLElement {
  return screen.getByRole('textbox', { name });
}

beforeEach(async () => {
  await getDb().links.clear();
  store = createUserStores(getDb()).links;
});

describe('LinksSection', () => {
  it('lists the links as external links with their kind and host, in order', async () => {
    await seed(
      { url: 'https://drive.google.com/file/d/x', title: 'Research report' },
      { url: 'example.com/page' },
    );
    renderSection();

    const links = await screen.findAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://drive.google.com/file/d/x',
      'https://example.com/page',
    ]);
    links.forEach((link) => {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });
    const title = within(links[0] ?? document.body).getByText('Research report');
    expect(title.getAttribute('dir')).toBe('auto');
    expect(links[0]?.textContent).toContain('Google Drive');
    expect(links[1]?.textContent).toContain('example.com');
    expect(plain(screen.getByText(/links$/u).textContent)).toBe('2 links');
  });

  // Review M4: a failed read is said, not shown as a section without links.
  it('says so when the links could not be read', async () => {
    const broken: LinkStore = {
      ...store,
      listByOwner: () => Promise.reject(new Error('the database refused the read')),
    };
    renderIn('en', <LinksSection repoId={1} store={broken} />);

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.links.read']);
  });

  it('says when there are no links', async () => {
    renderSection();

    expect(await screen.findByText(en['links.none'])).toBeDefined();
  });

  it('adds a link from the keyboard, with the host as the title when none is typed', async () => {
    renderSection();
    fireEvent.change(urlField(), { target: { value: 'example.com/doc' } });
    fireEvent.submit(urlField());

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['example.com']);
    });
    expect(urlField()).toHaveProperty('value', '');

    fireEvent.change(urlField(), { target: { value: 'https://claude.ai/chat/1' } });
    fireEvent.change(titleField(), { target: { value: 'Research chat' } });
    fireEvent.submit(titleField());

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['example.com', 'Research chat']);
    });
    expect(await screen.findByRole('link', { name: /Research chat/u })).toBeDefined();
  });

  it('shows the kind of the typed URL while it is typed', () => {
    renderSection();
    fireEvent.change(urlField(), { target: { value: 'https://drive.google.com/x' } });
    expect(plain(screen.getByText(/^Detected/u).textContent)).toBe('Detected: Google Drive');

    fireEvent.change(urlField(), { target: { value: 'notion.so/page' } });
    expect(plain(screen.getByText(/^Detected/u).textContent)).toBe('Detected: Notion');

    fireEvent.change(urlField(), { target: { value: 'javascript:alert(1)' } });
    expect(screen.queryByText(/^Detected/u)).toBeNull();
  });

  it('refuses a URL that is not http or https, and saves nothing', async () => {
    renderSection();
    fireEvent.change(urlField(), { target: { value: '  JavaScript:alert(1)' } });
    fireEvent.submit(urlField());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.links.scheme']);
    expect(urlField().getAttribute('aria-invalid')).toBe('true');
    expect(await titlesOf(1)).toEqual([]);
  });

  it('refuses a duplicate URL', async () => {
    await seed({ url: 'https://example.com/a' });
    renderSection();
    await screen.findByRole('link');
    fireEvent.change(urlField(), { target: { value: 'example.com/a' } });
    fireEvent.submit(urlField());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      en['errors.links.duplicate'],
    );
  });

  it('edits a title from the keyboard, and Escape cancels without leaving the pane', async () => {
    await seed({ url: 'https://example.com/a', title: 'Old title' });
    const onKeyDown = vi.fn();
    renderIn(
      'en',
      <div onKeyDown={onKeyDown}>
        <LinksSection repoId={1} store={store} />
      </div>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Edit the title of .?Old title/u }));
    const field = screen.getByRole('textbox', { name: /New title for .?Old title/u });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: /New title for/u })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Edit the title of .?Old title/u }));
    const again = screen.getByRole('textbox', { name: /New title for .?Old title/u });
    fireEvent.change(again, { target: { value: 'New title' } });
    fireEvent.keyDown(again, { key: 'Enter' });

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['New title']);
    });
  });

  it('moves a link up and down, and the ends cannot move further', async () => {
    await seed(
      { url: 'https://example.com/a', title: 'A' },
      { url: 'https://example.com/b', title: 'B' },
      { url: 'https://example.com/c', title: 'C' },
    );
    renderSection();
    await screen.findAllByRole('link');

    expect(screen.getByRole('button', { name: /Move .?A.? up/u })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Move .?C.? down/u })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: /Move .?B.? up/u }));
    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['B', 'A', 'C']);
    });

    fireEvent.click(screen.getByRole('button', { name: /Move .?B.? down/u }));
    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['A', 'B', 'C']);
    });
  });

  it('removes a link', async () => {
    await seed({ url: 'https://example.com/a', title: 'A' }, { url: 'https://example.com/b' });
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: /Remove the link .?A/u }));

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['example.com']);
    });
  });

  // Review M3: a keyboard user keeps the focus through moves and removals.
  it('keeps the focus on the move button of the moved link', async () => {
    await seed(
      { url: 'https://example.com/a', title: 'A' },
      { url: 'https://example.com/b', title: 'B' },
      { url: 'https://example.com/c', title: 'C' },
    );
    renderSection();
    await screen.findAllByRole('link');
    const down = screen.getByRole('button', { name: /Move .?A.? down/u });
    down.focus();
    fireEvent.click(down);

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['B', 'A', 'C']);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Move .?A.? down/u }));
    });
  });

  it('moves the focus to the other direction once a link reaches an end', async () => {
    await seed(
      { url: 'https://example.com/a', title: 'A' },
      { url: 'https://example.com/b', title: 'B' },
    );
    renderSection();
    await screen.findAllByRole('link');
    const down = screen.getByRole('button', { name: /Move .?A.? down/u });
    down.focus();
    fireEvent.click(down);

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Move .?A.? up/u }));
    });
  });

  it('moves the focus to the next link after a removal, then to the heading', async () => {
    await seed(
      { url: 'https://example.com/a', title: 'A' },
      { url: 'https://example.com/b', title: 'B' },
    );
    renderSection();
    await screen.findAllByRole('link');
    const removeA = screen.getByRole('button', { name: /Remove the link .?A/u });
    removeA.focus();
    fireEvent.click(removeA);

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('link', { name: /B/u }));
    });
    const removeB = screen.getByRole('button', { name: /Remove the link .?B/u });
    removeB.focus();
    fireEvent.click(removeB);

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: en['details.links'] }),
      );
    });
  });

  // Review L7: two quick presses move the link twice.
  it('moves a link twice when Move down is pressed twice before the list updates', async () => {
    await seed(
      { url: 'https://example.com/a', title: 'A' },
      { url: 'https://example.com/b', title: 'B' },
      { url: 'https://example.com/c', title: 'C' },
    );
    renderSection();
    await screen.findAllByRole('link');
    const down = screen.getByRole('button', { name: /Move .?A.? down/u });
    fireEvent.click(down);
    fireEvent.click(down);

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['B', 'C', 'A']);
    });
  });

  // Review L6: a second Enter while the first add is saving adds nothing and says nothing.
  it('adds a link once when Enter is pressed twice', async () => {
    renderSection();
    fireEvent.change(urlField(), { target: { value: 'example.com/once' } });
    fireEvent.submit(urlField());
    fireEvent.submit(urlField());

    await waitFor(async () => {
      expect(await titlesOf(1)).toEqual(['example.com']);
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Try-out 2026-11-08: in the details pane (about 300px) the four buttons beside the link left
  // the title as "קישור …" and the host as "g…". The title takes two lines, the host its full
  // width, and the buttons a labelled row of their own under the link, in the same order.
  it('gives the title two lines and the host its width, with the actions on a row below', async () => {
    await seed({ url: 'https://drive.google.com/file/d/x', title: 'A long research report' });
    renderSection();

    const link = await screen.findByRole('link');
    const title = within(link).getByText('A long research report');
    expect(title.className).toContain('line-clamp-2');
    expect(title.className).not.toContain('truncate');
    expect(within(link).getByText('drive.google.com').className).not.toContain('truncate');
    const actions = screen.getByRole('group', { name: /Actions for .?A long research report/u });
    expect(link.contains(actions)).toBe(false);
    expect(actions.closest('li')).toBe(link.closest('li'));
    expect(
      within(actions)
        .getAllByRole('button')
        .map((button) => plain(button.textContent)),
    ).toEqual([
      'Edit the title of A long research report',
      'Move A long research report up',
      'Move A long research report down',
      'Remove the link A long research report',
    ]);
  });

  it('works right to left in Hebrew, with a Hebrew title in its own direction', async () => {
    await seed({ url: 'https://docs.google.com/doc', title: 'דוח המחקר' });
    renderSection('he');

    const link = await screen.findByRole('link');
    expect(within(link).getByText('דוח המחקר').getAttribute('dir')).toBe('auto');
    expect(plain(screen.getByText('קישור אחד').textContent)).toBe('קישור אחד');
    fireEvent.change(urlField(he['links.url']), { target: { value: 'youtube.com/watch' } });
    expect(plain(screen.getByText(/^זוהה/u).textContent)).toBe('זוהה: וידאו');
    expect(urlField(he['links.url']).getAttribute('dir')).toBe('ltr');
    expect(titleField(he['links.title']).getAttribute('dir')).toBe('auto');
  });
});
