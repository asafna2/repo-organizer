// UI security review L-2: the page can make our host invisible and put it under the person's next
// click. A trusted click then does nothing for the three actions that disclose the repository's
// data or spend the token: "Show details", "Save in extension" and "Import from <login>". The other
// buttons (Hide, Open dashboard, the links) keep working: their residual is accepted (PRD 3.10).
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fakeSend, named, servicesOf, type SendMock } from '../../../tests/support/inject-ui';
import { InjectFrame } from './inject-services';
import { InjectToolbar } from './InjectToolbar';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const ANSWERS = {
  'annotations/get': { annotation: null },
  'links/listByOwner': { links: [] },
  'saved/add': { status: 'saved', repoId: 10 },
  'dashboard/open': { opened: true },
};

/** The frame with a host the page can make visible or not between two clicks. */
function renderShown(node: ReactElement, send: SendMock) {
  let shown = true;
  const services = { ...servicesOf(send), visible: () => shown };
  render(
    <InjectFrame services={services} locale="en">
      {node}
    </InjectFrame>,
  );
  return {
    hide: () => {
      shown = false;
    },
  };
}

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

describe('the actions that disclose data or spend the token', () => {
  it('opens no details from a click on an invisible panel, and still hides the page', async () => {
    const send = fakeSend(ANSWERS);
    const onHide = vi.fn(() => Promise.resolve(null));
    const host = renderShown(
      <RepoPagePanel fullName={FULL_NAME} onHide={onHide} onChanged={vi.fn()} />,
      send,
    );
    host.hide();

    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));
    await Promise.resolve();

    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('does not save in the extension from a click on an invisible panel', async () => {
    const send = fakeSend(ANSWERS);
    const host = renderShown(
      <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />,
      send,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    const save = await screen.findByRole('button', { name: 'Save in extension' });
    host.hide();

    fireEvent.click(save);
    await Promise.resolve();

    expect(typesSent(send)).not.toContain('saved/add');
  });

  it('does not open the import from a click on an invisible toolbar', async () => {
    const send = fakeSend(ANSWERS);
    const host = renderShown(<InjectToolbar owner="example-org" onHide={vi.fn()} />, send);
    host.hide();

    fireEvent.click(screen.getByRole('button', { name: named('Import from example-org') }));
    fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('dashboard/open', { route: '#/' });
    });
    expect(send).not.toHaveBeenCalledWith('dashboard/open', {
      route: '#/owner-import/example-org',
    });
  });
});
