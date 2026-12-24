import { describe, expect, it } from 'vitest';
import { landingOf, tokenFactOf, type LandingFacts } from './landing';

// D62, review F2: one decision for where a user lands, from local facts that need no token: the
// token's state, the Gist sync on or off, any user-data record on this device, and whether the
// synced-once marker names the stored profile's login.

function facts(overrides: Partial<LandingFacts> = {}): LandingFacts {
  return {
    token: 'connected',
    syncOff: true,
    hasRecords: false,
    markerMatches: true,
    restoring: false,
    neverSynced: false,
    ...overrides,
  };
}

describe('landingOf', () => {
  it('renews a lost token on a device that still holds data', () => {
    expect(landingOf(facts({ token: 'lost', hasRecords: true }))).toBe('renew');
    expect(landingOf(facts({ token: 'lost', hasRecords: true, markerMatches: false }))).toBe(
      'renew',
    );
  });

  it('restores from the token step a lost token on a device without data', () => {
    expect(landingOf(facts({ token: 'lost' }))).toBe('restore');
    expect(landingOf(facts({ token: 'lost', markerMatches: false, syncOff: false }))).toBe(
      'restore',
    );
  });

  it("points a connected device without data back to this account's backup", () => {
    expect(landingOf(facts())).toBe('restorable');
  });

  it.each([
    ['the sync is on, or not known to be off', facts({ syncOff: false })],
    ['the device holds a record', facts({ hasRecords: true })],
    ['the marker names another account, or none', facts({ markerMatches: false })],
    ['no token is stored', facts({ token: 'missing' })],
  ])('keeps the regular way when %s', (_case, given) => {
    expect(landingOf(given)).toBe('regular');
  });
});

// Review round 2 M1: the records of a restore that stopped halfway, with the sync off, are the
// restore's own: the device counts as empty, so the restore leads back and finishes.
describe('landingOf after a restore that stopped halfway', () => {
  it('counts the records of the restore as none while the sync is off', () => {
    expect(landingOf(facts({ token: 'lost', hasRecords: true, restoring: true }))).toBe('restore');
    expect(landingOf(facts({ hasRecords: true, restoring: true }))).toBe('restorable');
  });

  it('counts them as records once the sync is on', () => {
    expect(
      landingOf(facts({ token: 'lost', hasRecords: true, restoring: true, syncOff: false })),
    ).toBe('renew');
  });
});

// Review round 2 M3: a wiped device (its Gist state holds no sync) that gained records of its own,
// where this account's backup waits: the settings take the gist in with those records.
describe('landingOf for a wiped device that gained records', () => {
  it('leaves the backup to the settings', () => {
    expect(landingOf(facts({ hasRecords: true, neverSynced: true }))).toBe('mergeable');
  });

  it('is regular once a sync was recorded here, for another account, or with the sync on', () => {
    expect(landingOf(facts({ hasRecords: true }))).toBe('regular');
    expect(landingOf(facts({ hasRecords: true, neverSynced: true, markerMatches: false }))).toBe(
      'regular',
    );
    expect(landingOf(facts({ hasRecords: true, neverSynced: true, syncOff: false }))).toBe(
      'regular',
    );
  });

  it('keeps the restore for a device without data of its own, and the renewal', () => {
    expect(landingOf(facts({ neverSynced: true }))).toBe('restorable');
    expect(landingOf(facts({ hasRecords: true, neverSynced: true, restoring: true }))).toBe(
      'restorable',
    );
    expect(landingOf(facts({ token: 'lost', hasRecords: true, neverSynced: true }))).toBe('renew');
  });
});

describe('tokenFactOf', () => {
  it('reads the token fact from the auth state, and nothing while it loads', () => {
    expect(tokenFactOf('loading', false)).toBeNull();
    expect(tokenFactOf('connected', false)).toBe('connected');
    expect(tokenFactOf('missing', true)).toBe('lost');
    expect(tokenFactOf('missing', false)).toBe('missing');
  });
});
