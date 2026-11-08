// Code review M5: a route opened for a new capture or a repository's details carries a fresh visit
// mark, so a dashboard tab that already shows that route gets a new hash and reads it again.
import { describe, expect, it } from 'vitest';
import { freshRoute, visitOf } from './visit';

const NOW = Date.parse('2026-11-08T10:00:00Z');

describe('freshRoute', () => {
  it('adds the visit mark of this moment to the route', () => {
    expect(freshRoute('#/capture', NOW)).toBe(`#/capture?at=${String(NOW)}`);
    expect(freshRoute('#/repo/example-org/next.js', 7)).toBe('#/repo/example-org/next.js?at=7');
  });
});

describe('visitOf', () => {
  it('reads the visit mark of a hash, with or without other parameters', () => {
    expect(visitOf(`#/capture?at=${String(NOW)}`)).toBe(String(NOW));
    expect(visitOf('#/repo/example-org/atlas?q=maps&at=12')).toBe('12');
  });

  it('is null without a mark, or with one that is not a plain number', () => {
    expect(visitOf('#/capture')).toBeNull();
    expect(visitOf('')).toBeNull();
    expect(visitOf('#/capture?at=')).toBeNull();
    expect(visitOf('#/capture?at=soon')).toBeNull();
    expect(visitOf('#/capture?at=-1')).toBeNull();
    expect(visitOf(`#/capture?at=${'9'.repeat(17)}`)).toBeNull();
  });
});
