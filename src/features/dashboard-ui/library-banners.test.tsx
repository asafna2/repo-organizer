import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { tag } from '../../../tests/support/sync-data';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { LibraryRoute } from './LibraryRoute';

// D62, review F7: the library's banners share the Gist state. While the Gist sync is on, the
// backup keeps the data, so the export reminder that is due stays quiet; with the sync off it
// shows as before.

const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderLibrary(gist: GistStatusView) {
  const seen = playBackground(({ type }) =>
    type === 'gist/status' ? { status: gist } : { accepted: true },
  );
  renderIn(
    'en',
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
  return seen;
}

beforeEach(async () => {
  fakeBrowser.reset();
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '#/');
  const db = getDb();
  await Promise.all([db.repos, db.tags, db.gistState].map((table) => table.clear()));
  await db.tags.put(tag('t-1', 'React'));
});

describe('the library banners', () => {
  it('remind to export while the Gist sync is off', async () => {
    renderLibrary(gistStatus());

    expect(await screen.findByText(en['export.banner.never'])).toBeDefined();
  });

  it('leave the export to the Gist backup while the sync is on', async () => {
    const seen = renderLibrary(gistOn());

    await waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'gist/status', payload: {} });
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 80);
    });
    expect(screen.queryByText(en['export.banner.never'])).toBeNull();
  });
});
