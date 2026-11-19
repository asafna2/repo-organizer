// Third fix round (R3-8 to R3-10): link markers in `withLocalPrivacy`, case by case. A device that
// knows the repository is private writes a marker; another writes a pulled marker back in place
// of its own version; a marker ends with its device or when that device stops filtering; a
// tombstone never carries an address, unless a newer marker stands in its place.
import { describe, expect, it } from 'vitest';
import { at, data, link, meta } from '../../../tests/support/sync-data';
import type { Link } from '@/shared/db/types';
import { withLocalPrivacy, type PrivacyFacts } from './gist-privacy';
import type { LinkMarker } from './gist-schemas';

const SECRET = 'example-user/secret-plans';
const PRIVATE: PrivacyFacts = { privateIds: new Set([5]), privateNames: new Set([SECRET]) };
const secretLink = link('l1', { repoId: 7 }, `https://github.com/${SECRET}`, meta(2, 'device-b'));
const devices = { 'device-a': { lastSyncedAt: at(1) }, 'device-b': { lastSyncedAt: at(1) } };

const markerBy = (deviceId: string, stamp = meta(2, 'device-b')): LinkMarker => ({
  id: 'l1',
  privateMarker: true,
  markedBy: deviceId,
  ...stamp,
});

const linksOut = (links: readonly Link[], facts: PrivacyFacts, deviceId: string) =>
  withLocalPrivacy(data({ links, devices }), facts, deviceId).links as unknown as readonly (
    Link | LinkMarker
  )[];

describe('link markers (R3-8 to R3-10)', () => {
  it('writes a marker for a link to a private repository, with no address', () => {
    const out = linksOut([secretLink], PRIVATE, 'device-a');

    expect(out).toEqual([markerBy('device-a')]);
    expect(JSON.stringify(out)).not.toContain('secret');
  });

  it('writes a pulled marker back in place of its own version, or of none', () => {
    const facts = { privateIds: new Set<number>(), privateNames: new Set<string>() };
    const pulled = { ...facts, pulledMarkers: [markerBy('device-a')] };

    expect(linksOut([secretLink], pulled, 'device-b')).toEqual([markerBy('device-a')]);
    expect(linksOut([], pulled, 'device-c')).toEqual([markerBy('device-a')]);
  });

  it('ends a marker whose device left, or that its own device no longer filters', () => {
    const none = { privateIds: new Set<number>(), privateNames: new Set<string>() };

    expect(
      linksOut([secretLink], { ...none, pulledMarkers: [markerBy('device-gone')] }, 'device-b'),
    ).toEqual([secretLink]);
    expect(
      linksOut([secretLink], { ...none, pulledMarkers: [markerBy('device-a')] }, 'device-a'),
    ).toEqual([secretLink]);
  });

  it('sends every link tombstone without its address, unless a newer marker stands there', () => {
    const tombstone = { ...secretLink, ...meta(3, 'device-b', true) };
    const none = { privateIds: new Set<number>(), privateNames: new Set<string>() };
    const newer = { ...none, pulledMarkers: [markerBy('device-a', meta(4, 'device-a'))] };

    expect(linksOut([tombstone], none, 'device-b')).toEqual([
      { ...tombstone, url: 'https://github.com/', title: 'github.com' },
    ]);
    expect(linksOut([tombstone], newer, 'device-b')).toEqual([
      markerBy('device-a', meta(4, 'device-a')),
    ]);
  });
});
