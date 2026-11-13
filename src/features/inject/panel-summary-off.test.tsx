// Code review L5 (2026-11-12): SHOW_SUMMARY_INLINE is the one switch that moves the folders, tags
// and note flag of the head behind "Show details" (D59). Switched off, the closed head names none
// of them, and the details show the same summary at their top.
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  plain,
  renderInFrame,
  summaryOf,
  summaryStateOf,
} from '../../../tests/support/inject-ui';
import type * as HeadSummary from './RepoHeadSummary';
import { RepoPagePanel } from './RepoPagePanel';

vi.mock('./RepoHeadSummary', async (importOriginal) => ({
  ...(await importOriginal<typeof HeadSummary>()),
  SHOW_SUMMARY_INLINE: false,
}));

const STATE = libraryStateOf({
  summary: summaryStateOf({
    items: [{ kind: 'folder', id: 'f1', name: 'Research' }],
    noteStart: 'A note on the toolkit.',
  }),
});

describe('the summary switched behind the click', () => {
  it('leaves the closed head without names, and shows them at the top of the details', async () => {
    renderInFrame(
      <RepoPagePanel fullName="example-org/toolkit" onHide={vi.fn()} onChanged={vi.fn()} />,
      {
        send: fakeSend({
          'annotations/state': STATE,
          'annotations/get': { annotation: { ...summaryOf(), note: null } },
          'links/listByOwner': { links: [] },
        }),
      },
    );
    await screen.findByRole('button', { name: 'Edit in dashboard' });
    expect(document.querySelector('.ro-panel-head .ro-summary')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    await screen.findByRole('textbox', { name: 'Note on this repo' });
    const body = document.querySelector('.ro-panel-body');
    expect(body?.firstElementChild?.classList.contains('ro-summary')).toBe(true);
    expect(plain(body?.firstElementChild?.textContent)).toBe('Has a noteFolder: Research');
  });
});
