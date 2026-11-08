// @vitest-environment jsdom
// Code review M-B: a saved capture goes back in the tab's history, and that entry may be an earlier
// capture's mark. Code review L5: the tab keeps the marks it read (the newest 20), not the latest
// one, so a clock set backwards cannot hide a new capture: a mark is read only once it was seen.
// The single mark an earlier build kept still counts. A storage that fails or holds something
// else forgets, and never throws.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CAPTURE_READ_KEY,
  CAPTURE_READ_MAX,
  rememberCaptureRead,
  wasCaptureRead,
} from './capture-visits';

beforeEach(() => {
  sessionStorage.clear();
});

describe('the capture marks a tab read', () => {
  it('counts a mark as read once it was seen, whatever its order, and a new one as new', () => {
    rememberCaptureRead('20');

    expect(wasCaptureRead('20')).toBe(true);
    // A clock set backwards gives a new capture a smaller mark: it is new all the same.
    expect(wasCaptureRead('3')).toBe(false);
    expect(wasCaptureRead('21')).toBe(false);
    rememberCaptureRead('3');
    expect([wasCaptureRead('3'), wasCaptureRead('20')]).toEqual([true, true]);
  });

  it(`keeps the newest ${String(CAPTURE_READ_MAX)} marks it read`, () => {
    for (let mark = 1; mark <= CAPTURE_READ_MAX + 5; mark += 1) {
      rememberCaptureRead(String(mark));
    }

    expect(wasCaptureRead('5')).toBe(false);
    expect(wasCaptureRead('6')).toBe(true);
    expect(wasCaptureRead(String(CAPTURE_READ_MAX + 5))).toBe(true);
  });

  it('still counts the one mark an earlier build kept', () => {
    sessionStorage.setItem(CAPTURE_READ_KEY, '20');

    expect(wasCaptureRead('20')).toBe(true);
    rememberCaptureRead('21');
    expect([wasCaptureRead('20'), wasCaptureRead('21')]).toEqual([true, true]);
  });

  it('never counts a route without a mark as read, and keeps nothing for it', () => {
    rememberCaptureRead(null);

    expect(wasCaptureRead(null)).toBe(false);
    expect(sessionStorage.getItem(CAPTURE_READ_KEY)).toBeNull();
  });

  it('forgets a stored value that is not a mark or a list of marks', () => {
    sessionStorage.setItem(CAPTURE_READ_KEY, 'soon');
    expect(wasCaptureRead('1')).toBe(false);
    sessionStorage.setItem(CAPTURE_READ_KEY, '["1", {"x": 2}]');
    expect(wasCaptureRead('1')).toBe(false);

    rememberCaptureRead('5');
    expect(wasCaptureRead('5')).toBe(true);
  });

  it('reads nothing as read when the storage fails, and does not throw', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };

    expect(wasCaptureRead('1', broken)).toBe(false);
    expect(() => {
      rememberCaptureRead('1', broken);
    }).not.toThrow();
    expect(wasCaptureRead('1', null)).toBe(false);
  });
});
