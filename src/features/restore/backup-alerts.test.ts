import { describe, expect, it } from 'vitest';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { backupAlerts, type AlertFacts } from './backup-alerts';

// D62, R14 (Alerts.dc.html): which alerts the library shows when the backup is at risk. The token
// expires within a week; GitHub refuses the token while the backup is on (it stopped), or while
// it is off (the banner of today); the backup is off after a failure. Review F2: the backup waits
// on GitHub for a device without data, in place of the backup that is off.

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const ZONE = 'Asia/Jerusalem';
const AT = '2026-12-24T09:00:00.000Z';

function facts(overrides: Partial<AlertFacts> = {}): AlertFacts {
  return {
    authFailed: false,
    gist: gistStatus(),
    gistLoading: false,
    expiresAt: null,
    restorable: false,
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

    expect(backupAlerts(facts({ authFailed: true, gist: on }))).toEqual([
      { kind: 'stopped', since: AT },
    ]);
    expect(backupAlerts(facts({ authFailed: true, gist: gistOn({ lastSyncedAt: null }) }))).toEqual(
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
      facts({ authFailed: true, gist: gistOn(), expiresAt: inHours(30) }),
    );

    expect(alerts.map((alert) => alert.kind)).toEqual(['stopped']);
  });

  it("shows today's token banner when GitHub refuses the token while the backup is off", () => {
    expect(backupAlerts(facts({ authFailed: true, expiresAt: inHours(30) }))).toEqual([
      { kind: 'refused' },
    ]);
  });

  it('waits for the Gist state before telling a refused token apart', () => {
    const loading = { authFailed: true, gist: null, expiresAt: inHours(30) };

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

    expect(backupAlerts(facts({ restorable: true }))).toEqual([{ kind: 'waiting' }]);
    expect(backupAlerts(facts({ restorable: true, gist: failed }))).toEqual([{ kind: 'waiting' }]);
  });

  it('hides the waiting backup while GitHub refuses the token', () => {
    expect(backupAlerts(facts({ restorable: true, authFailed: true }))).toEqual([
      { kind: 'refused' },
    ]);
  });

  it('says nothing of a backup that is off until the landing is known', () => {
    const failed = gistStatus({
      lastError: { code: 'permission', messageKey: 'errors.gist.permission', at: AT },
    });

    expect(backupAlerts(facts({ restorable: null, gist: failed }))).toEqual([]);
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
