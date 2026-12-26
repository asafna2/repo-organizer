// D64 (review H): the reminder to export in the new look, a card on the raised surface. Its
// "Export now" is a secondary button: no fill, a border clear on the card (3:1 or more) and ink
// text (AA) in both themes; its link and its privacy note read at AA too.
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@/shared/ui/theme/contrast';
import { newLookBlocks, ruleFor } from '../../../../tests/support/css-blocks';
import { NEW_LOOK_TOKENS } from '../tokens';

const BLOCKS = newLookBlocks();

describe('the export card of the new look (review H)', () => {
  it('draws "Export now" with a border and ink text, and no fill', () => {
    const { body } = ruleFor(BLOCKS, 'page.css', '.rn-export-go');
    expect(body).toMatch(/background:\s*transparent;/u);
    expect(body).toMatch(/border:\s*1px solid var\(--rn-ink-3\);/u);
    expect(body).toMatch(/(?:^|;)\s*color:\s*var\(--rn-ink\);/u);
  });

  it('sits on the raised surface, with a plain link', () => {
    expect(ruleFor(BLOCKS, 'page.css', '.rn-export').body).toMatch(
      /background:\s*var\(--rn-raised\);/u,
    );
    const link = ruleFor(BLOCKS, 'page.css', '.rn-export-more').body;
    expect(link).toMatch(/color:\s*var\(--rn-ink-2\);/u);
    expect(link).toMatch(/text-decoration:\s*none;/u);
    expect(ruleFor(BLOCKS, 'page.css', '.rn-export-note').body).toMatch(
      /color:\s*var\(--rn-ink-3\);/u,
    );
  });

  describe.each(['light', 'dark'] as const)('in the %s theme', (theme) => {
    const tokens = NEW_LOOK_TOKENS[theme];
    it.each([
      ['the border of "Export now"', tokens.ink3, 3],
      ['the text of "Export now"', tokens.ink, 4.5],
      ['the link', tokens.ink2, 4.5],
      ['the privacy note', tokens.ink3, 4.5],
    ])('shows %s on the card', (_what, colour, ratio) => {
      expect(contrastRatio(colour, tokens.raised)).toBeGreaterThanOrEqual(ratio);
    });
  });
});
