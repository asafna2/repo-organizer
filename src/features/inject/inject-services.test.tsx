// The frame of every injected piece (T7.27, PRD 3.10): the extension's language and direction on
// the frame inside the shadow root, never on GitHub's page, and never editable. Security review
// M-1: a `contenteditable` ancestor the page sets must not make our fields' frame editable.
import { describe, expect, it } from 'vitest';
import { renderInFrame } from '../../../tests/support/inject-ui';

describe('InjectFrame', () => {
  it('carries the language and direction, and refuses to be editable', () => {
    const { container } = renderInFrame(<p>text</p>, { locale: 'he' });
    const frame = container.querySelector('.ro-frame');

    expect(frame?.getAttribute('lang')).toBe('he');
    expect(frame?.getAttribute('dir')).toBe('rtl');
    expect(frame?.getAttribute('contenteditable')).toBe('false');
  });
});
