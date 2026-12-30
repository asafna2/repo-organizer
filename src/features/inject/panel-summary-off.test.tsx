// Code review L5 (2026-11-12): SHOW_SUMMARY_INLINE is the one switch that moves the folders and
// tags of the head behind "Show details" (D59). Switched off, the closed head names none of them,
// and the details show the same summary at their top. D60 (2026-11-13): it also takes away the
// note row; the details show the note and the links themselves.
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
import { en } from '@/shared/i18n/en';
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
    links: [{ id: 'l1', host: 'docs.example.test', title: 'Docs' }],
    linkCount: 1,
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
    // D65: nor the row of its own under the head.
    expect(document.querySelector('.ro-summary-row')).toBeNull();
    expect(screen.queryByRole('group', { name: en['inject.noteRow.label'] })).toBeNull();
    expect(document.body.textContent).not.toContain('A note on the toolkit.');

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    await screen.findByRole('textbox', { name: 'Note on this repo' });
    const body = document.querySelector('.ro-panel-body');
    expect(body?.firstElementChild?.classList.contains('ro-summary')).toBe(true);
    expect(plain(body?.firstElementChild?.textContent)).toBe('Folder: Research');
  });
});
