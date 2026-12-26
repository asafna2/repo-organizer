import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../../../tests/support/export-import';
import { renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { fixedClock } from '@/shared/time/clock';
import { ExportReminder } from './ExportReminder';
import type * as ImportLimits from './import-limits';

// D64 (review H): in the new look the reminder to export is a raised card at the top of the
// panel, its "Export now" a clear secondary button (a border and ink text, no filled primary next
// to the others) and its link a plain one. Today's look keeps its banner.

const TOO_LARGE = 'too-large-marker';

vi.mock('./import-limits', async (importOriginal) => ({
  ...(await importOriginal<typeof ImportLimits>()),
  exportTooLargeForImport: (text: string) => text.includes(TOO_LARGE),
}));

const NOW = Date.parse('2026-11-03T10:00:00.000Z');

function renderReminder(variant?: 'new') {
  return renderIn(
    'he',
    <ExportReminder
      hasUserData
      gistBackupWorks={false}
      now={NOW}
      db={getDb()}
      appVersion={APP_VERSION}
      download={vi.fn()}
      clock={fixedClock(NOW)}
      {...(variant === undefined ? {} : { variant })}
    />,
  );
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.tags, db.notes].map((table) => table.clear()));
});

describe('ExportReminder in the new look (review H)', () => {
  it('is a raised card with a secondary "Export now" and a plain link', async () => {
    renderReminder('new');
    const text = await screen.findByText(he['export.banner.never']);

    const card = text.closest('.rn-export');
    expect(card).not.toBeNull();
    const action = screen.getByRole('button', { name: he['export.banner.action'] });
    expect(action.className).toBe('rn-export-go');
    const link = screen.getByRole('link', { name: he['export.banner.more'] });
    expect(link.className).toBe('rn-export-more');
    expect(link.getAttribute('href')).toBe('#/settings');
    expect(screen.getByText(he['export.privacy']).className).toBe('rn-export-note');
    expect(card?.querySelector('.bg-inv, .font-bold, .underline')).toBeNull();
  });

  it('keeps the card, with a secondary close, while an export needs a word', async () => {
    await createUserStores(getDb()).notes.save(1, TOO_LARGE);
    renderReminder('new');
    await screen.findByText(he['export.banner.never']);
    fireEvent.click(screen.getByRole('button', { name: he['export.banner.action'] }));

    const close = await screen.findByRole('button', { name: he['export.banner.dismiss'] });
    expect(close.className).toBe('rn-export-go');
    expect(close.closest('.rn-export')).not.toBeNull();
    fireEvent.click(close);
    expect(screen.queryByRole('button', { name: he['export.banner.dismiss'] })).toBeNull();
  });

  it("keeps today's banner in today's look", async () => {
    renderReminder();
    await screen.findByText(he['export.banner.never']);

    expect(document.querySelector('.rn-export')).toBeNull();
    expect(screen.getByRole('button', { name: he['export.banner.action'] }).className).toContain(
      'bg-inv',
    );
  });
});
