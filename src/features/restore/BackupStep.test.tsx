import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { playBackground, type Answer } from '../../../tests/support/background';
import { gistOn, gistStatus, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { BACKUP, EMPTY_COUNTS, backupWith, probeAnswer } from '../../../tests/support/restore-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { MessageKey } from '@/shared/i18n/en';
import { formatDayMonthTime } from '@/shared/time/day-month';
import { BackupStep } from './BackupStep';
import { TOKEN_SETTINGS_URL } from './restore-parts';

// D62, R6 (A2-Backup.dc.html, Alerts.dc.html item 4): step 2 looks for the backup with the new
// token and shows what it holds; "Restore everything" asks the background to take the gist in
// (review F1), with nothing to acknowledge. BackupStep-routes.test.tsx has the other answers.

const AT = '2026-12-24T10:00:00.000Z';

function failedRestore(messageKey: MessageKey) {
  return {
    outcome: { status: 'failed', error: { code: 'x', messageKey, at: AT }, disabled: true },
    status: gistStatus(),
  };
}

/** A background that answers the probe with `probe` and the restore with `restore`. */
function background(
  probe: unknown,
  restore: unknown = { outcome: SYNCED_OUTCOME, status: gistOn() },
) {
  const answer: Answer = ({ type }) => {
    if (type === 'gist/findBackup') {
      return probe;
    }
    return type === 'gist/restore' ? restore : { accepted: true };
  };
  return playBackground(answer);
}

function renderStep(locale: 'he' | 'en' = 'he', found: typeof BACKUP | null = null) {
  const onRestored = vi.fn();
  const onSkip = vi.fn();
  renderIn(
    locale,
    <BackupStep found={found} onRestored={onRestored} onSkip={onSkip} onOpenSettings={vi.fn()} />,
  );
  return { onRestored, onSkip };
}

function heading(name: string) {
  return screen.findByRole('heading', { level: 1, name });
}

function sentOf(seen: ReturnType<typeof playBackground>, type: string) {
  return seen.mock.calls.filter(([message]) => message.type === type);
}

describe('BackupStep: looking for the backup', () => {
  it('says it is looking, in a live region, until the probe answers', async () => {
    const seen = background(new Promise(() => undefined));
    renderStep();

    const title = await heading(he['restore.backup.searching']);
    expect(title.closest('[role="status"]')).not.toBeNull();
    expect(sentOf(seen, 'gist/findBackup')).toEqual([[{ type: 'gist/findBackup', payload: {} }]]);
  });

  it('does not look again for a backup the token step found', async () => {
    const seen = background(probeAnswer());
    renderStep('he', BACKUP);

    expect(await heading(he['restore.backup.title'])).toBeDefined();
    expect(sentOf(seen, 'gist/findBackup')).toEqual([]);
  });
});

describe('BackupStep: the backup found', () => {
  it('shows what the backup holds, when it was saved and its earlier versions', async () => {
    background(probeAnswer());
    renderStep();

    expect(await heading(he['restore.backup.title'])).toBeDefined();
    expect(screen.getByText(he['restore.backup.intro'])).toBeDefined();
    const card = screen.getByRole('region', { name: he['restore.backup.label'] });
    expect(within(card).getByText(he['restore.backup.secret'])).toBeDefined();
    const saved = formatDayMonthTime(BACKUP.savedAt, 'he');
    expect(plain(card.textContent)).toContain(`נשמר לאחרונה: ${saved}`);
    const tiles = within(card)
      .getAllByRole('listitem')
      .map((tile) => plain(tile.textContent));
    expect(tiles).toEqual(['24תגים', '26הערות', '16קישורים', '68ריפוזיטוריז שמורים', '1תיקייה']);
    expect(plain(card.textContent)).toContain('GitHub שומר גם 79 גרסאות קודמות של הגיבוי.');
  });

  it('opens the gist on GitHub in a new tab', async () => {
    background(probeAnswer());
    renderStep();

    const link = await screen.findByRole('link', {
      name: new RegExp(he['restore.backup.openGist']),
    });
    expect(link.getAttribute('href')).toBe(BACKUP.gistUrl);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noreferrer');
    expect(link.textContent).toContain(he['common.newTab']);
  });

  it('says what the click does, and where to restore later without it', async () => {
    background(probeAnswer());
    renderStep();

    const what = await screen.findByRole('heading', {
      level: 2,
      name: he['restore.backup.whatTitle'],
    });
    expect(what.parentElement?.textContent).toContain(he['restore.backup.what.library']);
    expect(what.parentElement?.textContent).toContain(he['restore.backup.what.on']);
    expect(plain(document.body.textContent)).toContain(
      'אפשר לשחזר אותו אחר כך בהגדרות, בקטע סנכרון בין מכשירים.',
    );
  });

  it.each([
    [2, 'GitHub also keeps one earlier version of the backup.'],
    [3, 'GitHub also keeps 2 earlier versions of the backup.'],
    [null, en['restore.backup.versionsUnknown']],
  ])('tells the earlier versions of %s revisions in English', async (revisions, text) => {
    background(probeAnswer({ backup: backupWith({ revisions }) }));
    renderStep('en');

    await heading(en['restore.backup.title']);
    expect(plain(document.body.textContent)).toContain(text);
  });

  it('tells no earlier version of a gist with one revision, and no link without its page', async () => {
    background(probeAnswer({ backup: backupWith({ revisions: 1, gistUrl: null }) }));
    renderStep('en');

    await heading(en['restore.backup.title']);
    expect(document.body.textContent).not.toMatch(/earlier version/u);
    expect(
      screen.queryByRole('link', { name: new RegExp(en['restore.backup.openGist']) }),
    ).toBeNull();
  });

  it('names one of a kind in the singular', async () => {
    const counts = { ...EMPTY_COUNTS, tags: 1, notes: 2, savedRepos: 1, folders: 2 };
    background(probeAnswer({ backup: backupWith({ counts }) }));
    renderStep();

    await heading(he['restore.backup.title']);
    const card = screen.getByRole('region', { name: he['restore.backup.label'] });
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((tile) => plain(tile.textContent)),
    ).toEqual(['1תג', '2הערות', '0קישורים', '1ריפוזיטורי שמור', '2תיקיות']);
  });

  it('continues without restoring to the library', async () => {
    background(probeAnswer());
    const { onSkip, onRestored } = renderStep();

    fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.skip'] }));

    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onRestored).not.toHaveBeenCalled();
  });
});

describe('BackupStep: restoring', () => {
  it('asks the background to restore, with nothing to acknowledge, and goes on once it synced', async () => {
    let finish: (value: unknown) => void = () => undefined;
    const seen = background(
      probeAnswer(),
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { onRestored } = renderStep();
    fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.restore'] }));

    const running = await screen.findByRole<HTMLButtonElement>('button', {
      name: he['restore.backup.restoring'],
    });
    expect(running.disabled).toBe(true);
    // Review L5: going on without the backup waits for the restore under way.
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: he['restore.backup.skip'] }).disabled,
    ).toBe(true);
    expect(sentOf(seen, 'gist/restore')).toEqual([[{ type: 'gist/restore', payload: {} }]]);
    expect(sentOf(seen, 'gist/enable')).toEqual([]);
    await act(async () => {
      finish({ outcome: SYNCED_OUTCOME, status: gistOn() });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(onRestored).toHaveBeenCalledWith(BACKUP.counts);
    });
  });

  it('shows how to add the permission when the token cannot use the gist', async () => {
    const seen = background(probeAnswer(), failedRestore('errors.gist.permission'));
    const { onRestored } = renderStep();
    fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.restore'] }));

    const help = await screen.findByRole('alert');
    const title = within(help).getByRole('heading', { level: 2 });
    expect(title.textContent).toBe(he['restore.permission.title']);
    // Review L7: the focus goes to the help, since the restore button's label changed back.
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    expect(
      within(help)
        .getAllByRole('listitem')
        .map((step) => plain(step.textContent)),
    ).toEqual([
      'לוחצים על הטוקן, ואז Edit',
      'בלשונית Account לוחצים Add permissions ובוחרים Gists',
      'בוחרים Read and write ולוחצים Update',
    ]);
    expect(
      within(help)
        .getByRole('link', { name: new RegExp(he['restore.card.openLink']) })
        .getAttribute('href'),
    ).toBe(TOKEN_SETTINGS_URL);
    expect(onRestored).not.toHaveBeenCalled();

    fireEvent.click(within(help).getByRole('button', { name: he['restore.backup.retry'] }));

    await waitFor(() => {
      expect(sentOf(seen, 'gist/findBackup')).toHaveLength(2);
    });
  });

  it.each([
    ['a failure', failedRestore('errors.gist.malformed'), 'errors.gist.malformed'],
    ['a busy sync', { outcome: { status: 'busy' }, status: gistOn() }, 'errors.gist.busy'],
    ['a sync that is off', { outcome: { status: 'off' }, status: gistStatus() }, 'errors.gist.off'],
    [
      'a background that cannot answer',
      'errors.messaging.unavailable',
      'errors.messaging.unavailable',
    ],
  ] as const)('reports %s and lets the user try again', async (_case, restore, key) => {
    const seen = background(probeAnswer(), restore);
    renderStep();
    fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.restore'] }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(he[key]);
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    const again = screen.getByRole<HTMLButtonElement>('button', {
      name: he['restore.backup.restore'],
    });
    expect(again.disabled).toBe(false);
    fireEvent.click(again);
    await waitFor(() => {
      expect(sentOf(seen, 'gist/restore')).toHaveLength(2);
    });
  });
});

describe('BackupStep: no backup, or no way to read it', () => {
  it('says no backup was found, how to add the permission, and opens the library', async () => {
    const seen = background(probeAnswer({ backup: null }));
    const { onSkip } = renderStep();

    expect(await heading(he['restore.none.title'])).toBeDefined();
    expect(screen.getByText(he['restore.none.body'])).toBeDefined();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(
      screen
        .getByRole('link', { name: new RegExp(he['restore.card.openLink']) })
        .getAttribute('href'),
    ).toBe(TOKEN_SETTINGS_URL);
    fireEvent.click(screen.getByRole('button', { name: he['onboarding.sync.open'] }));
    expect(onSkip).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: he['restore.backup.retry'] }));
    await waitFor(() => {
      expect(sentOf(seen, 'gist/findBackup')).toHaveLength(2);
    });
  });

  it('shows the permission help as the heading of the step when the probe was refused', async () => {
    background('errors.gist.permission');
    const { onSkip } = renderStep();

    const title = await heading(he['restore.permission.title']);
    expect(title.closest('[role="alert"]')).not.toBeNull();
    expect(plain(title.closest('[role="alert"]')?.textContent)).toContain(
      'חסרה לו ההרשאה Gists. מוסיפים אותה בדף הטוקן:',
    );
    fireEvent.click(screen.getByRole('button', { name: he['restore.backup.skip'] }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('reports any other failure of the probe and looks again on request', async () => {
    let answers = ['errors.github.network', probeAnswer()];
    playBackground(({ type }) => {
      if (type !== 'gist/findBackup') {
        return { accepted: true };
      }
      const [next, ...rest] = answers;
      answers = rest;
      return next;
    });
    renderStep();

    expect(await heading(he['restore.backup.failedTitle'])).toBeDefined();
    expect(screen.getByRole('alert').textContent).toBe(he['errors.github.network']);
    fireEvent.click(screen.getByRole('button', { name: he['restore.backup.retry'] }));

    expect(await heading(he['restore.backup.title'])).toBeDefined();
  });

  it('moves the focus to the heading of each answer, since the button that asked is gone', async () => {
    let answers = [probeAnswer({ backup: null }), probeAnswer()];
    playBackground(({ type }) => {
      if (type !== 'gist/findBackup') {
        return { accepted: true };
      }
      const [next, ...rest] = answers;
      answers = rest;
      return next;
    });
    renderStep();

    const none = await heading(he['restore.none.title']);
    await waitFor(() => {
      expect(document.activeElement).toBe(none);
    });
    fireEvent.click(screen.getByRole('button', { name: he['restore.backup.retry'] }));

    const found = await heading(he['restore.backup.title']);
    await waitFor(() => {
      expect(document.activeElement).toBe(found);
    });
  });
});
