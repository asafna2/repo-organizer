import { describe, expect, it } from 'vitest';
import { TRIAGE_KEYS, isEditableTarget, triageAction } from './triage-keys';

// T4.08, FR-07: the keys of the triage queue: t tag, f folder, j and k next and previous, s skip
// for this session, o open on GitHub. Typing in a field never triggers them, and neither does a
// key with Ctrl, Meta or Alt (browser shortcuts).

const plain = { ctrlKey: false, metaKey: false, altKey: false, editable: false };

describe('triageAction', () => {
  it('maps each letter to its action, in either case', () => {
    expect(['t', 'f', 'j', 'k', 's', 'o'].map((key) => triageAction({ ...plain, key }))).toEqual([
      'tag',
      'folder',
      'next',
      'previous',
      'skip',
      'open',
    ]);
    expect(triageAction({ ...plain, key: 'J' })).toBe('next');
    expect(TRIAGE_KEYS).toEqual({
      tag: 't',
      folder: 'f',
      next: 'j',
      previous: 'k',
      skip: 's',
      open: 'o',
    });
  });

  it('ignores other keys, keys with modifiers and keys typed in a field', () => {
    expect(triageAction({ ...plain, key: 'x' })).toBeNull();
    expect(triageAction({ ...plain, key: 'Enter' })).toBeNull();
    expect(triageAction({ ...plain, key: 't', ctrlKey: true })).toBeNull();
    expect(triageAction({ ...plain, key: 'o', metaKey: true })).toBeNull();
    expect(triageAction({ ...plain, key: 's', altKey: true })).toBeNull();
    expect(triageAction({ ...plain, key: 's', editable: true })).toBeNull();
  });

  // Phase 4 review H1: with the Hebrew layout (the default locale), the J key types U+05D7, so the
  // physical key (`code`) stands in when the typed letter is not one of the queue's keys.
  it('falls back to the physical key when the keyboard layout types another letter', () => {
    const codes = ['KeyT', 'KeyF', 'KeyJ', 'KeyK', 'KeyS', 'KeyO'];

    expect(triageAction({ ...plain, key: 'ח', code: 'KeyJ' })).toBe('next');
    expect(codes.map((code) => triageAction({ ...plain, key: 'א', code }))).toEqual([
      'tag',
      'folder',
      'next',
      'previous',
      'skip',
      'open',
    ]);
    expect(triageAction({ ...plain, key: 'ח', code: 'KeyX' })).toBeNull();
    expect(triageAction({ ...plain, key: 'ח', code: 'KeyJ', editable: true })).toBeNull();
    expect(triageAction({ ...plain, key: 'ח', code: 'KeyJ', ctrlKey: true })).toBeNull();
  });

  // A Latin layout keeps its own letters, as the `d` key of Phase 5 does: on Dvorak the J key
  // types h, which is no action, and the C key types j.
  it('matches a Latin layout by its letters only', () => {
    expect(triageAction({ ...plain, key: 'h', code: 'KeyJ' })).toBeNull();
    expect(triageAction({ ...plain, key: 'j', code: 'KeyC' })).toBe('next');
  });
});

describe('isEditableTarget', () => {
  it('finds fields and editable content, and nothing else', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const button = document.createElement('button');

    expect(isEditableTarget(document.createElement('input'))).toBe(true);
    expect(isEditableTarget(document.createElement('textarea'))).toBe(true);
    expect(isEditableTarget(document.createElement('select'))).toBe(true);
    expect(isEditableTarget(editable)).toBe(true);
    expect(isEditableTarget(button)).toBe(false);
    expect(isEditableTarget(document.body)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
