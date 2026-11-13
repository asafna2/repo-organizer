// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): the closed
// panel of a repository page says at once whether the repository is in the library, and how the
// viewer's fork stands (on the fork's page, and "You have a fork" on its upstream's). The line has
// a fixed place and one line of height, so the panel's box is the same whatever it says. D59: the
// head also draws a summary (at most four folders and tags and a count; panel-head.test.tsx); D60:
// the note row draws the start of the note and the first links (RepoNoteRow.test.tsx).
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  plain,
  renderInFrame,
  type SendMock,
} from '../../../tests/support/inject-ui';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const BEHIND = { state: 'behind', aheadBy: 0, behindBy: 3 } as const;

function renderPanel(
  state: LibraryState,
  send: SendMock = fakeSend({ 'annotations/state': state }),
) {
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
    send,
  });
  return send;
}

/** The parts of the state line, apart (the dot between them is drawn by CSS). */
function stateLine(): string {
  return Array.from(document.querySelectorAll('.ro-state > .ro-state-part'))
    .map((part) => plain(part.textContent))
    .join(' | ');
}

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

describe('the closed panel of a repository page', () => {
  it('says at once that the repository is in the library, and asks for no details', async () => {
    const send = renderPanel(libraryStateOf({ inLibrary: true, fork: null, upstreamFork: null }));

    await vi.waitFor(() => {
      expect(stateLine()).toBe('In your library');
    });
    expect(send).toHaveBeenCalledWith('annotations/state', { fullName: FULL_NAME });
    expect(typesSent(send)).not.toContain('annotations/get');
    expect(typesSent(send)).not.toContain('links/listByOwner');
    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
  });

  it('says that a repository is not in the library', async () => {
    renderPanel(libraryStateOf({ inLibrary: false, fork: null, upstreamFork: null }));

    await vi.waitFor(() => {
      expect(stateLine()).toBe('Not in your library');
    });
  });

  // The user's feedback (2026-11-12): the popup says "saved with you", and so does this chip.
  it.each([
    [true, 'שמור אצלך'],
    [false, 'לא שמור אצלך'],
  ])(
    'says in Hebrew whether it is saved with you (in the library: %s)',
    async (inLibrary, says) => {
      const send = fakeSend({
        'annotations/state': libraryStateOf({ inLibrary, fork: null, upstreamFork: null }),
      });
      renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
        send,
        locale: 'he',
      });

      await vi.waitFor(() => {
        expect(stateLine()).toBe(says);
      });
    },
  );

  it('says how the viewer’s fork stands, on the fork and on its upstream', async () => {
    renderPanel(libraryStateOf({ inLibrary: true, fork: BEHIND, upstreamFork: null }));
    await vi.waitFor(() => {
      expect(stateLine()).toBe('In your library | Behind by 3 commits');
    });
  });

  it('says that the viewer has a fork of the upstream, and how it stands', async () => {
    renderPanel(libraryStateOf({ inLibrary: false, fork: null, upstreamFork: BEHIND }));
    await vi.waitFor(() => {
      expect(stateLine()).toBe('Not in your library | You have a fork: Behind by 3 commits');
    });
  });

  it('keeps the line in its place, empty, until the answer comes', () => {
    renderPanel(
      libraryStateOf({ inLibrary: true, fork: null, upstreamFork: null }),
      vi.fn(() => new Promise<never>(() => undefined)),
    );

    expect(document.querySelector('.ro-state')).not.toBeNull();
    expect(stateLine()).toBe('');
  });

  it('asks again once the repository was saved in the extension', async () => {
    let saved = false;
    const send: SendMock = vi.fn((type: string) => {
      saved = saved || type === 'saved/add';
      const answers: Readonly<Record<string, unknown>> = {
        'annotations/state': libraryStateOf({ inLibrary: saved, fork: null, upstreamFork: null }),
        'annotations/get': { annotation: null },
        'links/listByOwner': { links: [] },
        'saved/add': { status: 'saved', repoId: 10 },
      };
      return Promise.resolve({ success: true, data: answers[type] });
    });
    renderPanel(libraryStateOf({ inLibrary: false, fork: null, upstreamFork: null }), send);

    // D59: Save in extension sits in the head of a repository outside the library.
    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));

    await vi.waitFor(() => {
      expect(stateLine()).toBe('In your library');
    });
  });
});
