// Re-review N4: "Delete and turn on again" opens the steps at step 3 once, and only for that
// re-enable. When sync is on again, a later "Turn off sync" opens the steps at step 1 with the
// focus on the section heading; and step 3 opens even when the live state shows sync off before
// the deletion answers.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground, playGistBackground } from '../../../tests/support/background';
import {
  connectGistToken,
  gistOn,
  gistStatus,
  SYNCED_OUTCOME,
} from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { INITIAL_GIST_STATE, saveGistState } from '@/features/gist-sync/gist-state-store';
import { getDb } from '@/shared/db/db';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const AT = '2026-11-19T11:59:00.000Z';
const ERROR = { code: 'incomplete', messageKey: 'errors.gist.incomplete', at: AT } as const;
const DAMAGED = gistOn({ phase: 'error', lastError: ERROR });
const STEP_3 = 'Step 3: before you turn it on';

beforeEach(async () => {
  fakeBrowser.reset();
  await connectGistToken();
});

async function deleteAndTurnOnAgain() {
  fireEvent.click(await screen.findByRole('button', { name: 'Delete and turn on again' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Delete the gist from GitHub?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
}

describe('turning sync on again after a reset (re-review N4)', () => {
  it('opens the steps at step 1 at a later turn off, with the focus on the section', async () => {
    playGistBackground(DAMAGED, (message) => {
      switch (message.type) {
        case 'gist/deleteGist':
        case 'gist/disable':
          return { status: gistStatus() };
        case 'gist/enable':
          return { outcome: SYNCED_OUTCOME, status: gistOn() };
        default:
          return 'errors.messaging.unsupported';
      }
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    await deleteAndTurnOnAgain();
    await screen.findByRole('heading', { name: STEP_3 });
    fireEvent.click(screen.getByRole('checkbox', { name: /a secret gist is not private/u }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn on and check now' }));

    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Turn off sync' }));

    const section = screen.getByRole('heading', { level: 2, name: 'Sync between devices' });
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(section);
    });
    expect(screen.queryByRole('heading', { name: STEP_3 })).toBeNull();
  });

  it('opens step 3 even when the live state shows sync off before the deletion answers', async () => {
    let deleted = false;
    let answerDelete: (data: unknown) => void = () => undefined;
    playBackground((message) => {
      if (message.type === 'gist/status') {
        return { status: deleted ? gistStatus() : DAMAGED };
      }
      if (message.type === 'gist/deleteGist') {
        deleted = true;
        return new Promise((resolve) => {
          answerDelete = resolve;
        });
      }
      return 'errors.messaging.unsupported';
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    await deleteAndTurnOnAgain();
    // The background has deleted and written its state; its answer is still on the way.
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE });
    await screen.findByRole('button', { name: 'Next' });

    answerDelete({ status: gistStatus() });

    const step = await screen.findByRole('heading', { name: STEP_3 });
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(step);
    });
  });
});
