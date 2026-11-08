// @vitest-environment jsdom
// Code review M-B: a saved capture goes back in the tab's history, and that entry may be an earlier
// capture's mark. The tab keeps the latest capture mark it read, so a mark at or below it reads
// nothing; a mark it has not reached yet is a new capture. A storage that fails or holds
// something else forgets, and never throws.
import { beforeEach, describe, expect, it } from 'vitest';
import { CAPTURE_READ_KEY, rememberCaptureRead, wasCaptureRead } from './capture-visits';

beforeEach(() => {
  sessionStorage.clear();
});

describe('the capture marks a tab read', () => {
  it('counts a mark at or below the latest one read as read, and a later one as new', () => {
    rememberCaptureRead('20');

    expect(wasCaptureRead('20')).toBe(true);
    expect(wasCaptureRead('3')).toBe(true);
    expect(wasCaptureRead('21')).toBe(false);
  });

  it('keeps the latest mark when an earlier one is read after it', () => {
    rememberCaptureRead('20');
    rememberCaptureRead('3');

    expect(sessionStorage.getItem(CAPTURE_READ_KEY)).toBe('20');
    expect(wasCaptureRead('19')).toBe(true);
  });

  it('never counts a route without a mark as read, and keeps nothing for it', () => {
    rememberCaptureRead(null);

    expect(wasCaptureRead(null)).toBe(false);
    expect(sessionStorage.getItem(CAPTURE_READ_KEY)).toBeNull();
  });

  it('forgets a stored value that is not a mark', () => {
    sessionStorage.setItem(CAPTURE_READ_KEY, 'soon');

    expect(wasCaptureRead('1')).toBe(false);
    rememberCaptureRead('5');
    expect(sessionStorage.getItem(CAPTURE_READ_KEY)).toBe('5');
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
