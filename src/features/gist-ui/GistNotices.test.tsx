// UI review M8: the rest of the state the background gives. The folders a merge repaired are a
// one-time notice, dismissed through gist/dismissNotice; near the size limit and other sync gists
// are short notice rows; clamped dates and records kept aside are one small grey line.
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { gistOn } from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const AT = '2026-11-19T11:59:00.000Z';

beforeEach(() => {
  fakeBrowser.reset();
});

describe('the notices of the state (UI review M8)', () => {
  it('shows repaired folders once, and dismisses them through gist/dismissNotice', async () => {
    let dismissed = false;
    const seen = playBackground((message) => {
      if (message.type === 'gist/status') {
        return { status: dismissed ? gistOn() : gistOn({ repairNotice: { count: 2, at: AT } }) };
      }
      if (message.type === 'gist/dismissNotice') {
        dismissed = true;
        return { status: gistOn() };
      }
      return 'errors.messaging.unsupported';
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect(
      await screen.findByText('Sync fixed 2 folders whose place no longer fit the tree.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));

    await vi.waitFor(() => {
      expect(screen.queryByText(/Sync fixed 2 folders/u)).toBeNull();
    });
    expect(seen).toHaveBeenCalledWith({ type: 'gist/dismissNotice', payload: {} });
  });

  it('shows near the limit, other sync gists, and clamped or skipped records', async () => {
    playBackground((message) =>
      message.type === 'gist/status'
        ? {
            status: gistOn({
              nearLimit: true,
              duplicateGists: 2,
              clampedRecords: 3,
              skippedRecords: 1,
            }),
          }
        : 'errors.messaging.unsupported',
    );
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect(await screen.findByText(en['gist.notice.sizeNear'])).toBeTruthy();
    expect(screen.getByText(/2 other sync gists were found on your account/u)).toBeTruthy();
    const line = screen.getByText(/3 items in the gist had a date far in the future/u);
    expect(plain(line.textContent)).toContain('1 item of the gist could not be read');
  });
});
