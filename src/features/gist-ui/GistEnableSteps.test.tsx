// T8.09, SettingsB.dc.html (off): the sync section shows three steps. The third gates "Turn on
// and check now" behind the "a secret gist is not private" acknowledgement, and the enable carries
// it to `gist/enable`. A failed check is said in the step, and the token step can open the token
// page.
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { gistOn, gistStatus, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

beforeEach(() => {
  fakeBrowser.reset();
});

function answers(enableAnswer: unknown) {
  return playBackground((message) => {
    if (message.type === 'gist/status') {
      return { status: gistStatus() };
    }
    if (message.type === 'gist/enable') {
      return enableAnswer;
    }
    return 'errors.messaging.unsupported';
  });
}

async function toConfirmStep(next: string) {
  fireEvent.click(await screen.findByRole('button', { name: next }));
  fireEvent.click(screen.getByRole('button', { name: next }));
}

describe('GistSyncSection while sync is off', () => {
  it('walks three steps, and turns on only after the acknowledgement', async () => {
    const seen = answers({ outcome: SYNCED_OUTCOME, status: gistOn() });
    renderIn('he', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'שלב 1: מה זה עושה' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'שלבי ההפעלה' }).children).toHaveLength(3);
    await toConfirmStep('הבא');
    const enable = screen.getByRole('button', { name: 'הפעלה ובדיקה עכשיו' });

    expect(screen.getByRole('heading', { name: 'שלב 3: לפני שמפעילים' })).toBeTruthy();
    expect(enable).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'הבנתי ש-Gist סודי זה לא פרטי' }));
    fireEvent.click(enable);

    expect(await screen.findByRole('button', { name: 'סנכרון עכשיו' })).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/enable',
      payload: { acknowledgedSecretNotPrivate: true },
    });
  });

  it('goes back a step, and opens the token page from the token step', async () => {
    answers('errors.messaging.unsupported');
    const onNavigate = vi.fn();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={onNavigate} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace the token' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onNavigate).toHaveBeenCalledWith('/onboarding/token');
    expect(screen.getByRole('heading', { name: 'Step 1: what it does' })).toBeTruthy();
  });

  it('says why the check failed, and keeps the steps', async () => {
    const failed = {
      status: 'failed',
      error: {
        code: 'permission',
        messageKey: 'errors.gist.permission',
        at: '2026-11-19T12:00:00.000Z',
      },
      disabled: true,
    };
    answers({ outcome: failed, status: gistStatus() });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await toConfirmStep('Next');
    fireEvent.click(screen.getByRole('checkbox', { name: /a secret gist is not private/u }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn on and check now' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Gists: Read and write');
    expect(screen.getByRole('heading', { name: 'Step 3: before you turn it on' })).toBeTruthy();
  });
});
