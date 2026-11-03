import { describe, expect, it } from 'vitest';
import { FOLLOW_UP_TRIAGE_KEY, isFollowUpTriageKey } from './triage-key';

describe('the d key of the unsorted queue (P5, T5.07)', () => {
  it('is d, also with Caps Lock or Shift', () => {
    expect(FOLLOW_UP_TRIAGE_KEY).toBe('d');
    expect(isFollowUpTriageKey({ key: 'd' })).toBe(true);
    expect(isFollowUpTriageKey({ key: 'D', shiftKey: true })).toBe(true);
  });

  it('is the same physical key on a Hebrew layout', () => {
    expect(isFollowUpTriageKey({ key: 'ג', code: 'KeyD' })).toBe(true);
  });

  it('leaves shortcuts with Ctrl, Alt or Meta and other keys alone', () => {
    expect(isFollowUpTriageKey({ key: 'd', ctrlKey: true })).toBe(false);
    expect(isFollowUpTriageKey({ key: 'd', altKey: true })).toBe(false);
    expect(isFollowUpTriageKey({ key: 'd', metaKey: true })).toBe(false);
    expect(isFollowUpTriageKey({ key: 'f', code: 'KeyF' })).toBe(false);
  });
});
