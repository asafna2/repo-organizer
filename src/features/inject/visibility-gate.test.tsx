// UI security review L-2: the page can make our host invisible and put it under the person's next
// click. A trusted click then does nothing for the three actions that disclose the repository's
// data or spend the token: "Show details", "Save in extension" and "Add from <login>". The other
// buttons (Hide, Open dashboard, the links) keep working: their residual is accepted (PRD 3.10).
// Code review M1: a refused click is never silent: the piece says why in its status line, and the
// Diagnostics screen gets the name of the check, nothing else.
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  named,
  servicesOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import { InjectFrame } from './inject-services';
import { InjectToolbar } from './InjectToolbar';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
// D59: Show details is in the head of a repository in the library (or while its state is
// unknown), Save in extension in the head of one outside it.
const ANSWERS = {
  'annotations/get': { annotation: null },
  'annotations/state': libraryStateOf({ inLibrary: true }),
  'links/listByOwner': { links: [] },
  'saved/add': { status: 'saved', repoId: 10 },
  'dashboard/open': { opened: true },
  'inject/diagnostic': { recorded: true },
};
const OUTSIDE = { ...ANSWERS, 'annotations/state': libraryStateOf({ inLibrary: false }) };

/** The frame with a host the page can make visible or not between two clicks. */
function renderShown(node: ReactElement, send: SendMock) {
  let shown = true;
  const services = { ...servicesOf(send), refusal: () => (shown ? null : ('filter' as const)) };
  render(
    <InjectFrame services={services} locale="en">
      {node}
    </InjectFrame>,
  );
  return {
    hide: () => {
      shown = false;
    },
    show: () => {
      shown = true;
    },
  };
}

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

const HIDDEN = en['errors.inject.hiddenHost'];

function diagnosticOf(surface: string) {
  return { surface, reason: 'hidden-host', anchor: 'host', property: 'filter' };
}

describe('the actions that disclose data or spend the token', () => {
  it('opens no details from a click on an invisible panel, says why, and still hides', async () => {
    const send = fakeSend(ANSWERS);
    const onHide = vi.fn(() => Promise.resolve(null));
    const host = renderShown(
      <RepoPagePanel fullName={FULL_NAME} onHide={onHide} onChanged={vi.fn()} />,
      send,
    );
    host.hide();

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));

    expect(await screen.findByText(HIDDEN)).toBeTruthy();
    expect(typesSent(send)).not.toContain('annotations/get');
    expect(send).toHaveBeenCalledWith('inject/diagnostic', diagnosticOf('repo-page'));
    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  // Code review L8 (round 3): the reason of a refused click must not stay after one that worked.
  it('clears the reason of a refused click once a later click opens the details', async () => {
    const send = fakeSend(ANSWERS);
    const host = renderShown(
      <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />,
      send,
    );
    host.hide();
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(await screen.findByText(HIDDEN)).toBeTruthy();
    host.show();

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));

    await vi.waitFor(() => {
      expect(typesSent(send)).toContain('annotations/get');
    });
    expect(screen.queryByText(HIDDEN)).toBeNull();
  });

  it('does not save in the extension from a click on an invisible panel, and says why', async () => {
    const send = fakeSend(OUTSIDE);
    const host = renderShown(
      <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />,
      send,
    );
    const save = await screen.findByRole('button', { name: 'Save in extension' });
    host.hide();

    fireEvent.click(save);

    expect(await screen.findByText(HIDDEN)).toBeTruthy();
    expect(typesSent(send)).not.toContain('saved/add');
    expect(send).toHaveBeenCalledWith('inject/diagnostic', diagnosticOf('repo-page'));
  });

  it('does not open the import from a click on an invisible toolbar, and says why', async () => {
    const send = fakeSend(ANSWERS);
    const host = renderShown(<InjectToolbar owner="example-org" onHide={vi.fn()} />, send);
    host.hide();

    fireEvent.click(
      screen.getByRole('button', { name: named('Add the missing from example-org') }),
    );

    expect(await screen.findByText(HIDDEN)).toBeTruthy();
    expect(send).toHaveBeenCalledWith('inject/diagnostic', diagnosticOf('owner-page'));
    fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));
    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('dashboard/open', { route: '#/' });
    });
    expect(send).not.toHaveBeenCalledWith('dashboard/open', {
      route: '#/owner-import/example-org',
    });
  });
});
