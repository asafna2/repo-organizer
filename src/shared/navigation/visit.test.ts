// Code review M5: a route opened for a new capture or a repository's details carries a fresh visit
// mark, so a dashboard tab that already shows that route gets a new hash and reads it again.
import { describe, expect, it } from 'vitest';
import { freshRoute, isLaterVisit, visitOf } from './visit';

const NOW = Date.parse('2026-11-08T10:00:00Z');

describe('freshRoute', () => {
  it('adds the visit mark of this moment to the route', () => {
    expect(freshRoute('#/capture', NOW)).toBe(`#/capture?at=${String(NOW)}`);
    expect(freshRoute('#/repo/example-org/next.js', 7)).toBe('#/repo/example-org/next.js?at=7');
  });

  // Try-out 2026-11-12: the popup's quick save opens the repository with a "just saved" mark.
  it('joins a route that has parameters already with "&"', () => {
    expect(freshRoute('#/repo/example-org/atlas?saved=new', 7)).toBe(
      '#/repo/example-org/atlas?saved=new&at=7',
    );
  });

  // Code review L6: a mark that is not one (and so reads as none) is replaced, never doubled.
  it('replaces a broken mark instead of adding a second one', () => {
    expect(freshRoute('#/repo/example-org/atlas?at=abc', 7)).toBe('#/repo/example-org/atlas?at=7');
    expect(freshRoute('#/repo/example-org/atlas?at=&saved=new', 7)).toBe(
      '#/repo/example-org/atlas?at=7&saved=new',
    );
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

// Code review M-A, M-B: Back and Forward bring an older mark again, which is no new visit.
describe('isLaterVisit', () => {
  it('compares two marks as numbers, past what a double holds exactly', () => {
    expect(isLaterVisit('2', '1')).toBe(true);
    expect(isLaterVisit('10', '9')).toBe(true);
    expect(isLaterVisit('9', '10')).toBe(false);
    expect(isLaterVisit('7', '0007')).toBe(false);
    expect(isLaterVisit('9007199254740993', '9007199254740992')).toBe(true);
  });

  it('takes any mark as later than none', () => {
    expect(isLaterVisit('1', null)).toBe(true);
  });
});
