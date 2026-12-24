import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { playBackground, type Answer } from '../../../tests/support/background';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { backupWith, probeAnswer } from '../../../tests/support/restore-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { BackupStep } from './BackupStep';

// D62, review F1: step 2 offers the backup only when the restore can take it whole: a backup
// that holds something, the sync off and no record on this device. A device that syncs already
// runs one sync and opens the library; one with data of its own is sent to the settings; an
// empty backup counts as none. The background's refusals of the restore lead to the same views.

const EMPTY = { tags: 0, notes: 0, links: 0, savedRepos: 0, folders: 0 };

function background(probe: unknown, restore: unknown = new Promise(() => undefined)) {
  const answer: Answer = ({ type }) => {
    if (type === 'gist/findBackup') {
      return probe;
    }
    if (type === 'gist/restore') {
      return restore;
    }
    return type === 'gist/syncNow'
      ? { outcome: { status: 'busy' }, status: gistOn() }
      : { accepted: true };
  };
  return playBackground(answer);
}

function renderStep(locale: 'he' | 'en' = 'he') {
  const onRestored = vi.fn();
  const onSkip = vi.fn();
  const onOpenSettings = vi.fn();
  renderIn(locale, <BackupStep found={null} {...{ onRestored, onSkip, onOpenSettings }} />);
  return { onRestored, onSkip, onOpenSettings };
}

function sentOf(seen: ReturnType<typeof playBackground>, type: string) {
  return seen.mock.calls.filter(([message]) => message.type === type);
}

function refusal(reason: string) {
  return { outcome: { status: 'refused', reason }, status: gistStatus() };
}

async function pressRestore(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.restore'] }));
}

describe('BackupStep: answers that offer no restore', () => {
  it('runs one sync and opens the library when the sync is on already', async () => {
    const seen = background(probeAnswer({ syncOn: true }));
    const { onSkip, onRestored } = renderStep();

    await waitFor(() => {
      expect(onSkip).toHaveBeenCalledTimes(1);
    });
    expect(sentOf(seen, 'gist/syncNow')).toEqual([[{ type: 'gist/syncNow', payload: {} }]]);
    expect(screen.queryByRole('button', { name: he['restore.backup.restore'] })).toBeNull();
    expect(onRestored).not.toHaveBeenCalled();
  });

  it('says this computer has data of its own, and opens the settings or the library', async () => {
    const seen = background(probeAnswer({ localEmpty: false }));
    const { onSkip, onOpenSettings } = renderStep();

    const title = await screen.findByRole('heading', {
      level: 1,
      name: he['restore.backup.notEmptyTitle'],
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    expect(plain(title.parentElement?.textContent)).toContain(
      'יש כאן כבר תגים, הערות או קישורים, ולכן השחזור לא רץ מכאן. אפשר להפעיל את הגיבוי בהגדרות, בקטע סנכרון בין מכשירים.',
    );
    expect(screen.queryByRole('button', { name: he['restore.backup.restore'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: he['restore.backup.openSettings'] }));
    fireEvent.click(screen.getByRole('button', { name: he['onboarding.sync.open'] }));

    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(sentOf(seen, 'gist/restore')).toEqual([]);
  });

  it('says it in English too', async () => {
    background(probeAnswer({ localEmpty: false }));
    renderStep('en');

    const title = await screen.findByRole('heading', {
      level: 1,
      name: en['restore.backup.notEmptyTitle'],
    });
    expect(plain(title.parentElement?.textContent)).toContain(
      'It already has tags, notes or links, so the restore does not run from here. You can turn the backup on in the settings, in the Sync between devices section.',
    );
    expect(screen.getByRole('button', { name: en['restore.backup.openSettings'] })).toBeDefined();
  });

  it('treats a backup that holds nothing as no backup', async () => {
    background(probeAnswer({ backup: backupWith({ counts: EMPTY }) }));
    renderStep();

    expect(
      await screen.findByRole('heading', { level: 1, name: he['restore.none.title'] }),
    ).toBeDefined();
  });
});

describe('BackupStep: the background refuses the restore', () => {
  it('runs one sync and opens the library when the sync was turned on meanwhile', async () => {
    const seen = background(probeAnswer(), refusal('sync-on'));
    const { onSkip, onRestored } = renderStep();
    await pressRestore();

    await waitFor(() => {
      expect(onSkip).toHaveBeenCalledTimes(1);
    });
    expect(sentOf(seen, 'gist/syncNow')).toHaveLength(1);
    expect(onRestored).not.toHaveBeenCalled();
  });

  it.each([
    ['not-empty', 'restore.backup.notEmptyTitle'],
    ['no-gist', 'restore.none.title'],
  ] as const)('shows the view of the refusal %s, with the focus on it', async (reason, key) => {
    background(probeAnswer(), refusal(reason));
    const { onRestored } = renderStep();
    await pressRestore();

    const title = await screen.findByRole('heading', { level: 1, name: he[key] });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    expect(onRestored).not.toHaveBeenCalled();
  });
});
