// T7.08, T7.16, T7.24 (GitHubInject #4, PRD 3.10): the panel of a repository page. Round 3, D56
// (it reverses UI security review L-3 on the user's request): closed, it is the brand, a line of
// library state (panel-state.test.tsx), "Show details" and Hide, and it asks for that state only;
// a trusted "Show details" asks for the whole note and the links. The note saves on Save at once and by autosave after typing stops
// (repo-page-note-autosave.test.tsx), never on leaving the field (security review M-1), and never
// empty (the dashboard clears notes); a draft that is not saved yet survives a close. Tags are added from the vocabulary or created; links open from the background by id, are
// added and renamed here, and removed in the dashboard. A repository outside the library offers
// "Save in extension" once opened. A synthetic click does nothing.
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  named,
  plain,
  renderInFrame,
  summaryOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const SUMMARY = summaryOf({
  tags: [{ id: 't1', name: 'self-hosted', color: 'mint' }],
  notePreview: 'The beginning of the note',
  linkCount: 1,
});
const DETAIL = { ...SUMMARY, note: 'The beginning of the note, and the rest of it.' };
const LINK = { id: 'l1', host: 'claude.ai', title: 'Research chat', position: 1 };
const ANSWERS = {
  'annotations/get': { annotation: DETAIL },
  'links/listByOwner': { links: [LINK] },
  'annotations/update': { annotation: DETAIL },
  'tags/search': { tags: [{ id: 't2', name: 'to-try', color: null }] },
  'tags/create': { tag: { id: 't3', name: 'brand-new', color: null } },
  'links/open': { opened: true },
  'links/add': { link: { id: 'l2', host: 'example.com', title: 'Docs', position: 2 } },
  'links/update': { link: { ...LINK, title: 'Renamed chat' } },
  'dashboard/open': { opened: true },
  'saved/add': { status: 'saved', repoId: 10 },
};

function panel(options: { readonly trusted?: boolean; readonly send?: SendMock } = {}) {
  const send = options.send ?? fakeSend(ANSWERS);
  const onHide = vi.fn(() => Promise.resolve(null));
  const onChanged = vi.fn();
  const view = renderInFrame(
    <RepoPagePanel fullName={FULL_NAME} onHide={onHide} onChanged={onChanged} />,
    { send, trusted: options.trusted ?? true },
  );
  return { send, onHide, onChanged, view };
}

function typesSent(send: ReturnType<typeof fakeSend>): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

async function opened() {
  const result = panel();
  fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
  await screen.findByRole('textbox', { name: 'Note on this repo' });
  return result;
}

describe('RepoPagePanel, closed', () => {
  it('is the brand, the state, Show details and Hide, and asks for no details until opened', () => {
    const { send } = panel();
    const region = screen.getByRole('region', { name: 'Repo Organizer: this repo' });

    expect(
      within(region)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Show details', '']);
    expect(plain(region.textContent)).toBe('Repo OrganizerShow details');
    expect(screen.queryByRole('button', { name: 'Save in extension' })).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
  });

  it('ignores a synthetic click on Show details and on Hide', async () => {
    const { send, onHide } = panel({ trusted: false });

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));
    await Promise.resolve();

    expect(typesSent(send)).toEqual(['annotations/state']);
    expect(onHide).not.toHaveBeenCalled();
  });

  it('hides the page from a trusted click', () => {
    const { onHide } = panel();

    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));

    expect(onHide).toHaveBeenCalledTimes(1);
  });

  // Code review L8: "Hide details" while the details load keeps the panel closed.
  it('stays closed when the person closes it before the details arrive', async () => {
    const base = fakeSend(ANSWERS);
    let release: () => void = () => undefined;
    const late = new Promise<void>((resolve) => {
      release = resolve;
    });
    const send: SendMock = vi.fn(async (type: string, payload: unknown) => {
      await late;
      return base(type, payload);
    });
    panel({ send });

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    release();
    await vi.waitFor(() => {
      // The library state of the closed panel (D56), then the note and the links.
      expect(send).toHaveBeenCalledTimes(3);
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Note on this repo' })).toBeNull();
  });
});

describe('RepoPagePanel, open', () => {
  it('asks for the whole note and the links, and shows each link by host and title only', async () => {
    const { send } = await opened();

    expect(typesSent(send).toSorted()).toEqual([
      'annotations/get',
      'annotations/state',
      'links/listByOwner',
    ]);
    expect(screen.getByRole('textbox', { name: 'Note on this repo' })).toHaveProperty(
      'value',
      DETAIL.note,
    );
    const link = screen.getByRole('button', { name: named('Open in a new tab: Research chat') });
    expect(plain(link.textContent)).toContain('claude.ai');
    expect(document.body.innerHTML).not.toContain('https://');
  });

  it('saves the note on Save once, not on each key', async () => {
    const { send, onChanged } = await opened();
    const field = screen.getByRole('textbox', { name: 'Note on this repo' });

    fireEvent.change(field, { target: { value: 'A new note' } });
    expect(typesSent(send)).not.toContain('annotations/update');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('Saved');
    expect(send).toHaveBeenCalledWith('annotations/update', {
      fullName: FULL_NAME,
      note: 'A new note',
    });
    expect(onChanged).toHaveBeenCalled();
    fireEvent.blur(field);
    expect(typesSent(send).filter((type) => type === 'annotations/update')).toHaveLength(1);
  });

  // Security review M-1: a page that calls focus() elsewhere makes the browser fire a trusted blur
  // on our field, so leaving the field is not a person and writes nothing.
  it('sends nothing when the field loses focus, even by a trusted blur', async () => {
    const { send } = await opened();
    const field = screen.getByRole('textbox', { name: 'Note on this repo' });

    fireEvent.change(field, { target: { value: 'Changed on leaving' } });
    fireEvent.blur(field);
    fireEvent.focusOut(field);
    await Promise.resolve();

    expect(typesSent(send)).not.toContain('annotations/update');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false);
  });

  it('flushes on close, and keeps the draft while that save has not landed', async () => {
    const base = fakeSend(ANSWERS);
    const send: SendMock = vi.fn((type: string, payload: unknown) =>
      type === 'annotations/update' ? new Promise(() => undefined) : base(type, payload),
    );
    const note = 'Not saved yet';
    panel({ send });
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Note on this repo' }), {
      target: { value: note },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    const field = await screen.findByRole('textbox', { name: 'Note on this repo' });
    expect(field).toHaveProperty('value', note);
    expect(send).toHaveBeenCalledWith('annotations/update', { fullName: FULL_NAME, note });
  });

  it('takes "Saved" away as soon as the person types again', async () => {
    await opened();
    const field = screen.getByRole('textbox', { name: 'Note on this repo' });
    fireEvent.change(field, { target: { value: 'First' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');

    fireEvent.change(field, { target: { value: 'First, then more' } });

    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('never sends an empty note: it offers the dashboard instead', async () => {
    const { send } = await opened();

    fireEvent.change(screen.getByRole('textbox', { name: 'Note on this repo' }), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/open the repository in the dashboard/u)).toBeTruthy();
    expect(typesSent(send)).not.toContain('annotations/update');
    const status = screen.getByText(/open the repository in the dashboard/u).parentElement;
    fireEvent.click(
      within(status ?? document.body).getByRole('button', { name: 'Edit in dashboard' }),
    );
    expect(send).toHaveBeenCalledWith('dashboard/open', { route: `#/repo/${FULL_NAME}` });
  });
});

describe('RepoPagePanel tags', () => {
  it('adds a tag of the vocabulary', async () => {
    const { send } = await opened();

    fireEvent.click(screen.getByRole('button', { name: 'Add a tag' }));
    fireEvent.click(await screen.findByRole('button', { name: 'to-try' }));

    // Security review M-2: only the new tag goes; the background adds it to the stored set.
    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('annotations/update', {
        fullName: FULL_NAME,
        addTagId: 't2',
      });
    });
  });

  it('creates a tag that does not exist yet, then adds it', async () => {
    const { send } = await opened();

    fireEvent.click(screen.getByRole('button', { name: 'Add a tag' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Find or create a tag' }), {
      target: { value: 'brand-new' },
    });
    fireEvent.click(await screen.findByRole('button', { name: named('Create "brand-new"') }));

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('annotations/update', {
        fullName: FULL_NAME,
        addTagId: 't3',
      });
    });
    expect(send).toHaveBeenCalledWith('tags/create', { name: 'brand-new' });
  });
});

describe('RepoPagePanel links', () => {
  it('opens a link through the background, by its id', async () => {
    const { send } = await opened();

    fireEvent.click(
      screen.getByRole('button', { name: named('Open in a new tab: Research chat') }),
    );

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('links/open', { fullName: FULL_NAME, id: 'l1' });
    });
  });

  it('adds a link and edits the title of another', async () => {
    const { send } = await opened();

    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Link address' }), {
      target: { value: 'example.com/docs' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Title (optional)' }), {
      target: { value: 'Docs' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    expect(
      await screen.findByRole('button', { name: named('Open in a new tab: Docs') }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: named('Edit title: Research chat') }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Link title' }), {
      target: { value: 'Renamed chat' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save title' }));

    expect(
      await screen.findByRole('button', { name: named('Open in a new tab: Renamed chat') }),
    ).toBeTruthy();
    expect(send).toHaveBeenCalledWith('links/add', {
      fullName: FULL_NAME,
      url: 'example.com/docs',
      title: 'Docs',
    });
    expect(send).toHaveBeenCalledWith('links/update', {
      fullName: FULL_NAME,
      id: 'l1',
      title: 'Renamed chat',
    });
  });

  it('sends the person to the dashboard to remove links', async () => {
    const { send } = await opened();

    fireEvent.click(screen.getByRole('button', { name: 'Remove links in the dashboard' }));

    expect(send).toHaveBeenCalledWith('dashboard/open', { route: `#/repo/${FULL_NAME}` });
  });
});

describe('RepoPagePanel after a refused write', () => {
  it('shows a busy answer quietly and lets the person save the same note again', async () => {
    const send = fakeSend(ANSWERS);
    const busyOnce: typeof send = vi.fn((type: string, payload: unknown) =>
      type === 'annotations/update' &&
      busyOnce.mock.calls.filter(([sent]) => sent === 'annotations/update').length === 1
        ? Promise.resolve({ success: false, error: 'errors.inject.busy' })
        : send(type, payload),
    );
    panel({ send: busyOnce });
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Note on this repo' }), {
      target: { value: 'Try again later' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Too many changes from github.com/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(busyOnce.mock.calls.filter(([type]) => type === 'annotations/update')).toHaveLength(2);
  });
});

/** A background where the repository is outside the library until `saved/add`. */
function outsideTheLibrary(): SendMock {
  const base = fakeSend(ANSWERS);
  let saved = false;
  return vi.fn((type: string, payload: unknown) => {
    if (type === 'annotations/get') {
      return Promise.resolve({ success: true, data: { annotation: saved ? DETAIL : null } });
    }
    saved = saved || type === 'saved/add';
    return base(type, payload);
  });
}

describe('RepoPageSaved in the panel', () => {
  // UI security review L-3: whether the repository is in the library shows only once opened.
  it('offers Save in extension once opened for a repository outside the library', async () => {
    const { send } = panel({ send: outsideTheLibrary() });

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    expect(await screen.findByText("This repo isn't in your library.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide details' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save in extension' })).toBeTruthy();
    expect(typesSent(send)).not.toContain('saved/add');
  });

  // Code review M4, D65: Save in extension goes away, so the focus moves on to the tag field.
  it('saves it in the extension, then shows its details with the tag field ready', async () => {
    const { send, onChanged } = panel({ send: outsideTheLibrary() });
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));

    expect(await screen.findByRole('textbox', { name: 'Note on this repo' })).toBeTruthy();
    expect(send).toHaveBeenCalledWith('saved/add', { fullName: FULL_NAME });
    expect(onChanged).toHaveBeenCalled();
    const field = await screen.findByRole('textbox', { name: 'Find or create a tag' });
    await vi.waitFor(() => expect(document.activeElement).toBe(field));
  });

  it('marks a saved repository and opens the dashboard to remove it', async () => {
    const saved = { ...SUMMARY, sources: { starred: false, owned: false, saved: true } };
    const send = fakeSend({
      ...ANSWERS,
      'annotations/get': { annotation: { ...DETAIL, ...saved } },
    });
    panel({ send });

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove from the extension in the dashboard' }),
    );

    expect(send).toHaveBeenCalledWith('dashboard/open', { route: `#/repo/${FULL_NAME}` });
  });
});
