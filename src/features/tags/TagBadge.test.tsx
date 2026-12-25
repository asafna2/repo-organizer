import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { STICKER_TONES } from '@/shared/ui/theme/tokens';
import { InheritedTagBadge, TagBadge, tagTone } from './TagBadge';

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

  // D63: a tag an own fork shows from its original: dashed, its title and a hidden prefix say
  // where it comes from.
  it.each([
    ['en', en],
    ['he', he],
  ] as const)('draws a tag of the original dashed, saying where from (%s)', (locale, catalog) => {
    renderIn(
      locale,
      <InheritedTagBadge
        tag={{ id: 'tag-1', name: 'React', color: 'sky' }}
        from="example-org/tool"
      />,
    );

    const sticker = screen.getByText('React').closest('[data-tone]');
    expect(sticker?.getAttribute('data-tone')).toBe('sky');
    expect(sticker?.className).toContain('border-dashed');
    expect(plain(sticker?.getAttribute('title'))).toBe(
      catalog['tags.fromOriginal.title'].replace('{parent}', 'example-org/tool'),
    );
    const prefix = screen.getByText(catalog['tags.fromOriginal.prefix']);
    expect(prefix.className).toContain('sr-only');
    expect(plain(sticker?.textContent)).toBe(`${catalog['tags.fromOriginal.prefix']} React`);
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
