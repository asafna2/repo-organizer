import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { STICKER_TONES } from '@/shared/ui/theme/tokens';
import { TagBadge, tagTone } from './TagBadge';

// T3.09, D50: a tag is a sticker in one of the eight fills: its own color, or, without one, a fill
// picked from its id, so the same tag looks the same everywhere and after a reload.

describe('tagTone', () => {
  it('uses the color of the tag', () => {
    expect(tagTone({ id: 'tag-1', color: 'mint' })).toBe('mint');
  });

  it('picks a stable fill from the id when the tag has no color', () => {
    const tones = ['a', 'b', 'tag-1', 'tag-2', 'research', 'מחקר'].map((id) =>
      tagTone({ id, color: null }),
    );

    expect(tones.every((tone) => STICKER_TONES.includes(tone))).toBe(true);
    expect(tagTone({ id: 'tag-1', color: null })).toBe(tones[2]);
    expect(new Set(tones).size).toBeGreaterThan(1);
  });
});

describe('TagBadge', () => {
  it('shows the name on its sticker', () => {
    renderIn('en', <TagBadge tag={{ id: 'tag-1', name: 'research', color: 'sky' }} />);

    const name = screen.getByText('research');
    expect(name.closest('[data-tone]')?.getAttribute('data-tone')).toBe('sky');
  });

  it('isolates a Hebrew name in a right-to-left page and an English one', () => {
    renderIn('he', <TagBadge tag={{ id: 'tag-2', name: 'מחקר', color: null }} />);

    const name = screen.getByText('מחקר');
    expect(name.tagName).toBe('BDI');
    expect(name.closest('[data-tone]')?.getAttribute('data-tone')).toBe(
      tagTone({ id: 'tag-2', color: null }),
    );
  });
});
