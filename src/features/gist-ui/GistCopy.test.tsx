// UI review M7: the copy and order of the Settings mockups. Notes that wait are a bold count and
// the mockup's sentence, with Review; the "on" view goes status row, notes to review, then the
// failed sync; and in Hebrew every Gist string says "מחשב", except the section's title.
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { gistOn } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { gistSyncHe } from '@/shared/i18n/catalog/gist-sync.he';
import { gistUiHe } from '@/shared/i18n/catalog/gist-ui.he';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

beforeEach(() => {
  fakeBrowser.reset();
});

function show(status: GistStatusView, locale: 'he' | 'en' = 'he') {
  playBackground((message) =>
    message.type === 'gist/status' ? { status } : 'errors.messaging.unsupported',
  );
  const onNavigate = vi.fn();
  renderIn(locale, <GistSyncSection now={NOW} onNavigate={onNavigate} />);
  return onNavigate;
}

describe('the notes that wait (SettingsAlerts)', () => {
  it('are a bold count and the mockup sentence, with Review', async () => {
    const onNavigate = show(gistOn({ waitingNotes: [1, 2, 3], waitingNoteCount: 3 }));

    const count = await screen.findByText('3 הערות מחכות');
    expect(count.tagName).toBe('STRONG');
    expect(screen.getByText('יש להן יותר מדי גרסאות לבדיקה. כל השאר מסתנכרן.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'לבדיקה' })[0] as HTMLElement);

    expect(onNavigate).toHaveBeenCalledWith('/conflicts');
  });
});

describe('the order of the "on" view (SettingsB)', () => {
  it('goes status row, notes to review, then the failed sync', async () => {
    const error = {
      code: 'race',
      messageKey: 'errors.gist.race',
      at: '2026-11-19T11:59:00.000Z',
    } as const;
    show(gistOn({ conflicts: 2, phase: 'error', lastError: error }), 'en');

    const syncNow = await screen.findByRole('button', { name: 'Sync now' });
    const review = screen.getByText('2 notes to review');
    const failed = screen.getByText('Sync failed', { selector: 'strong' });

    expect(syncNow.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(review.compareDocumentPosition(failed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the Hebrew of Gist sync', () => {
  it('says "מחשב" everywhere, except the section title', () => {
    const strings = [...Object.entries(gistSyncHe), ...Object.entries(gistUiHe)]
      .filter(([key]) => key !== 'gistUi.title')
      .map(([, value]) => JSON.stringify(value));

    expect(strings.filter((text) => text.includes('מכשיר'))).toEqual([]);
    expect(gistUiHe['gistUi.title']).toBe('סנכרון בין מכשירים');
  });
});
