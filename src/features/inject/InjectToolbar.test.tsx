// T7.08 (GitHubInject #1, #5): the toolbar opens the dashboard, hides the page, and on an owner page
// opens the dashboard's import route for that owner (T7.23). Every action needs a trusted event; a
// synthetic click from the page does nothing. A busy answer shows quietly, with no retry.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  named,
  plain,
  renderInFrame,
  servicesOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { InjectFrame } from './inject-services';
import { InjectShowButton, InjectToolbar } from './InjectToolbar';

// Round 3, D56 (the user's item 16; it reverses L-3 on the user's request): the bar of an owner
// page says "In your library: N of M", and its button to add the missing ones is the same
// whatever N and M are, so the bar's box does not change with the library.
const IMPORT = { name: named('Add the missing from example-org') };

function ownerBar(count: unknown) {
  const send = fakeSend({ 'owner/libraryCount': count, 'dashboard/open': { opened: true } });
  renderInFrame(<InjectToolbar owner="example-org" onHide={vi.fn()} />, { send });
  return send;
}

function countLine(): string {
  return plain(document.querySelector('.ro-state')?.textContent);
}

describe('the bar of an owner page', () => {
  it('says how many of the owner’s public repos are in the library', async () => {
    const send = ownerBar({ inLibrary: 36, publicRepos: 52 });

    await vi.waitFor(() => {
      expect(countLine()).toBe('In your library: 36 of 52');
    });
    expect(send).toHaveBeenCalledWith('owner/libraryCount', { login: 'example-org' });
    expect(screen.getByRole('button', IMPORT)).toBeTruthy();
  });

  it('gives the count alone when GitHub’s count is not known, and keeps the same button', async () => {
    ownerBar({ inLibrary: 52, publicRepos: null });

    await vi.waitFor(() => {
      expect(countLine()).toBe('In your library: 52');
    });
    expect(screen.getByRole('button', IMPORT)).toBeTruthy();
  });

  // Code review L3 (round 3): saves without a repository row (a restore, a repository made
  // private) can count more than GitHub's public repositories; "5 of 3" would read wrong.
  it('gives the count alone when the library holds more than GitHub counts', async () => {
    ownerBar({ inLibrary: 5, publicRepos: 3 });

    await vi.waitFor(() => {
      expect(countLine()).toBe('In your library: 5');
    });
  });

  // Code review L2 (round 3): GitHub moves between owner pages without a reload, and the bar of
  // the next owner must not say the last owner's count while its own is asked.
  it('drops the count of the last owner as soon as the page names another', async () => {
    const send: SendMock = vi.fn((_type: string, payload: unknown) =>
      (payload as { readonly login: string }).login === 'example-org'
        ? Promise.resolve({ success: true, data: { inLibrary: 36, publicRepos: 52 } })
        : new Promise<never>(() => undefined),
    );
    const services = servicesOf(send);
    const bar = (owner: string) => (
      <InjectFrame services={services} locale="en">
        <InjectToolbar owner={owner} onHide={vi.fn()} />
      </InjectFrame>
    );
    const view = render(bar('example-org'));
    await vi.waitFor(() => {
      expect(countLine()).toBe('In your library: 36 of 52');
    });

    view.rerender(bar('example-team'));

    expect(countLine()).toBe('');
  });

  it('keeps the count line in its place, empty, when the count cannot be had', async () => {
    const send = fakeSend({ 'dashboard/open': { opened: true } });
    renderInFrame(<InjectToolbar owner="example-org" onHide={vi.fn()} />, { send });

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('owner/libraryCount', { login: 'example-org' });
    });
    expect(document.querySelector('.ro-state')).not.toBeNull();
    expect(countLine()).toBe('');
  });
});

describe('InjectToolbar', () => {
  it('says how many repositories of the page are in the library', () => {
    renderInFrame(<InjectToolbar count={3} onHide={vi.fn()} />);

    const toolbar = screen.getByRole('region', { name: 'Repo Organizer on this page' });
    expect(plain(toolbar.textContent)).toContain('3 repos on this page are in your library');
  });

  it('opens the dashboard from a trusted click', async () => {
    const send = fakeSend({ 'dashboard/open': { opened: true } });
    renderInFrame(<InjectToolbar count={0} onHide={vi.fn()} />, { send });

    fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('dashboard/open', { route: '#/' });
    });
    expect(screen.getByText('No repo on this page is in your library yet')).toBeTruthy();
  });

  it('opens the import route of the owner of an owner page', async () => {
    const send = fakeSend({ 'dashboard/open': { opened: true } });
    renderInFrame(<InjectToolbar owner="example-org" onHide={vi.fn()} />, { send });

    fireEvent.click(screen.getByRole('button', IMPORT));

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('dashboard/open', { route: '#/owner-import/example-org' });
    });
  });

  it('hides the page, and shows a busy answer quietly without trying again', async () => {
    const onHide = vi.fn(() => Promise.resolve('errors.inject.busy' as const));
    renderInFrame(<InjectToolbar count={1} onHide={onHide} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Too many changes from github.com');
    });
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('does nothing on a synthetic click from the page', async () => {
    const send = fakeSend({ 'dashboard/open': { opened: true } });
    const onHide = vi.fn(() => Promise.resolve(null));
    renderInFrame(<InjectToolbar owner="example-org" onHide={onHide} />, { send, trusted: false });

    fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));
    fireEvent.click(screen.getByRole('button', IMPORT));
    fireEvent.click(screen.getByRole('button', { name: 'Hide Repo Organizer on this page' }));
    await Promise.resolve();

    // Only the owner count of D56, which the bar asks for as it mounts.
    expect(send.mock.calls.map(([type]) => type)).toEqual(['owner/libraryCount']);
    expect(onHide).not.toHaveBeenCalled();
  });
});

describe('InjectShowButton', () => {
  it('shows the page again from a trusted click only', async () => {
    const onShow = vi.fn(() => Promise.resolve(null));
    const untrusted = renderInFrame(<InjectShowButton onShow={onShow} />, { trusted: false });
    fireEvent.click(screen.getByRole('button', { name: 'Show Repo Organizer' }));
    await Promise.resolve();
    expect(onShow).not.toHaveBeenCalled();
    untrusted.unmount();

    renderInFrame(<InjectShowButton onShow={onShow} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Repo Organizer' }));

    expect(onShow).toHaveBeenCalledTimes(1);
  });
});
