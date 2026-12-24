import { describe, expect, it } from 'vitest';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { backupAlerts, type AlertFacts } from './backup-alerts';

// D62, R14 (Alerts.dc.html): which alerts the library shows when the backup is at risk. The token
// expires within a week; GitHub refuses the token while the backup is on (it stopped), or while
// it is off (the banner of today); the backup is off after a failure. Review F2: the backup waits
// on GitHub for a device without data, in place of the backup that is off. Review F3: only a
// refusal of the token saved last counts, and the backup that is off hides while it lasts.
// Review round 2 M3: it waits for the settings on a wiped device that gained records.

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const ZONE = 'Asia/Jerusalem';
const AT = '2026-12-24T09:00:00.000Z';
/** When the token in use was saved: before AT, so a refusal at AT is of this token. */
const VERIFIED = '2026-12-24T08:00:00.000Z';
const BEFORE = '2026-12-24T07:00:00.000Z';

function facts(overrides: Partial<AlertFacts> = {}): AlertFacts {
  return {
    authFailedAt: null,
    verifiedAt: VERIFIED,
    gist: gistStatus(),
    gistLoading: false,
    expiresAt: null,
    landing: 'regular',
    now: NOW,
    timeZone: ZONE,
    ...overrides,
  };
}

function inHours(hours: number): string {
  return new Date(NOW + hours * 3_600_000).toISOString();
}

describe('backupAlerts', () => {
  it('shows nothing while the token is good and the backup is on or never was', () => {
    expect(backupAlerts(facts())).toEqual([]);
    expect(backupAlerts(facts({ gist: gistOn() }))).toEqual([]);
    expect(backupAlerts(facts({ gist: null }))).toEqual([]);
  });

  it.each([
    ['later today', 5, 0],
    ['tomorrow', 20, 1],
    ['in two days', 44, 2],
    ['in five days', 5 * 24, 5],
    ['in a week', 7 * 24, 7],
  ])('counts the local days to an expiry %s', (_case, hours, days) => {
    expect(backupAlerts(facts({ expiresAt: inHours(hours) }))).toEqual([
      { kind: 'expiring', days },
    ]);
  });

  it.each([
    ['more than a week ahead', inHours(7 * 24 + 1)],
    ['in the past', inHours(-1)],
    ['without an expiry', null],
    ['not asked yet', undefined],
  ])('says nothing of an expiry %s', (_case, expiresAt) => {
    expect(backupAlerts(facts({ expiresAt }))).toEqual([]);
  });

  it('says the backup stopped when GitHub refuses the token while it is on', () => {
    const on = gistOn({ lastSyncedAt: AT });

    expect(backupAlerts(facts({ authFailedAt: AT, gist: on }))).toEqual([
      { kind: 'stopped', since: AT },
    ]);
    expect(backupAlerts(facts({ authFailedAt: AT, gist: gistOn({ lastSyncedAt: null }) }))).toEqual(
      [{ kind: 'stopped', since: null }],
    );
  });

  it('reads a refusal from the last error of the Gist sync too', () => {
    const refused = gistOn({
      phase: 'error',
      lastSyncedAt: AT,
      lastError: { code: 'token', messageKey: 'errors.gist.tokenRefused', at: AT },
    });

    expect(backupAlerts(facts({ gist: refused }))).toEqual([{ kind: 'stopped', since: AT }]);
  });

  it('puts the stopped backup in place of the expiry', () => {
    const alerts = backupAlerts(
      facts({ authFailedAt: AT, gist: gistOn(), expiresAt: inHours(30) }),
    );

    expect(alerts.map((alert) => alert.kind)).toEqual(['stopped']);
  });

  it("shows today's token banner when GitHub refuses the token while the backup is off", () => {
    expect(backupAlerts(facts({ authFailedAt: AT, expiresAt: inHours(30) }))).toEqual([
      { kind: 'refused' },
    ]);
  });

  it('waits for the Gist state before telling a refused token apart', () => {
    const loading = { authFailedAt: AT, gist: null, expiresAt: inHours(30) };

    expect(backupAlerts(facts({ ...loading, gistLoading: true }))).toEqual([]);
    expect(backupAlerts(facts(loading))).toEqual([{ kind: 'refused' }]);
  });

  it('says the backup is off when a failure stopped it, not when the user turned it off', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ gist: failed }))).toEqual([{ kind: 'off' }]);
    expect(backupAlerts(facts({ gist: gistStatus() }))).toEqual([]);
  });

  it('says the backup waits on GitHub, in place of the backup that is off', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ landing: 'restorable' }))).toEqual([{ kind: 'waiting' }]);
    expect(backupAlerts(facts({ landing: 'restorable', gist: failed }))).toEqual([
      { kind: 'waiting' },
    ]);
  });

  it('hides the waiting backup while GitHub refuses the token', () => {
    expect(backupAlerts(facts({ landing: 'restorable', authFailedAt: AT }))).toEqual([
      { kind: 'refused' },
    ]);
  });

  it('says the backup waits for the settings on a wiped device with records, as the off one', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ landing: 'mergeable' }))).toEqual([{ kind: 'waitingMerge' }]);
    expect(backupAlerts(facts({ landing: 'mergeable', gist: failed }))).toEqual([
      { kind: 'waitingMerge' },
    ]);
    expect(backupAlerts(facts({ landing: 'mergeable', authFailedAt: AT }))).toEqual([
      { kind: 'refused' },
    ]);
  });

  it('says nothing of a backup that is off until the landing is known', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ landing: null, gist: failed }))).toEqual([]);
  });

  describe('the refusals of a token replaced since (review F3)', () => {
    const oldGist = { code: 'token', messageKey: 'errors.gist.tokenRefused', at: BEFORE } as const;

    it('shows neither the stopped backup nor the token banner for them', () => {
      const on = gistOn({ phase: 'error', lastError: oldGist });

      expect(backupAlerts(facts({ authFailedAt: BEFORE, gist: on }))).toEqual([]);
      expect(backupAlerts(facts({ authFailedAt: BEFORE }))).toEqual([]);
    });

    it('reminds of the expiry again, since the token in use is not refused', () => {
      expect(backupAlerts(facts({ authFailedAt: BEFORE, expiresAt: inHours(30) }))).toEqual([
        { kind: 'expiring', days: 1 },
      ]);
    });

    it('counts a refusal at the very time of the save', () => {
      expect(backupAlerts(facts({ authFailedAt: VERIFIED }))).toEqual([{ kind: 'refused' }]);
    });

    it('counts every refusal when no profile tells when the token was saved', () => {
      expect(backupAlerts(facts({ authFailedAt: BEFORE, verifiedAt: null }))).toEqual([
        { kind: 'refused' },
      ]);
    });

    // Review round 2 L6: a save time still to come (the clock ran ahead when the token was saved),
    // or one that is no time, tells nothing, so every refusal counts.
    it.each([
      ['still to come', inHours(2)],
      ['that cannot be read', 'yesterday'],
    ])('counts every refusal for a save time %s', (_case, verifiedAt) => {
      const old = gistStatus({ lastError: oldGist });

      expect(backupAlerts(facts({ authFailedAt: BEFORE, verifiedAt }))).toEqual([
        { kind: 'refused' },
      ]);
      expect(backupAlerts(facts({ gist: old, verifiedAt }))).toEqual([{ kind: 'refused' }]);
    });

    it("takes a save within one step of the library's clock as made already", () => {
      const justSaved = new Date(NOW + 20_000).toISOString();

      expect(backupAlerts(facts({ authFailedAt: BEFORE, verifiedAt: justSaved }))).toEqual([]);
    });

    it('counts none until the profile was read', () => {
      expect(backupAlerts(facts({ authFailedAt: AT, verifiedAt: undefined }))).toEqual([]);
    });

    it("shows the token banner for the Gist sync's own refusal while the backup is off", () => {
      const current = gistStatus({ lastError: { ...oldGist, at: AT } });

      expect(backupAlerts(facts({ gist: current }))).toEqual([{ kind: 'refused' }]);
      expect(backupAlerts(facts({ gist: gistStatus({ lastError: oldGist }) }))).toEqual([
        { kind: 'off' },
      ]);
    });

    it('hides the backup that is off while the token is refused', () => {
      const failed = gistStatus({
        lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
      });

      expect(backupAlerts(facts({ authFailedAt: AT, gist: failed }))).toEqual([
        { kind: 'refused' },
      ]);
    });
  });

  it('shows an expiry and a backup that is off together', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ gist: failed, expiresAt: inHours(30) }))).toEqual([
      { kind: 'expiring', days: 1 },
      { kind: 'off' },
    ]);
  });
});
