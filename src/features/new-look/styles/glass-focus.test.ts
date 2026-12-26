// D64 (review E): a control of glass over a cover (the details' close button, a card's quick
// actions) draws its focus ring in white inside its glass, since the page's ring outside it would
// sit on the cover's own colours (1.1:1 over the lightest in the light theme). tokens.test.ts
// checks the white ring on the chip glass over the lightest and the darkest colour a cover paints.
import { describe, expect, it } from 'vitest';
import { newLookBlocks, ruleFor } from '../../../../tests/support/css-blocks';

describe('the focus ring of a glass control over a cover (review E)', () => {
  it.each([
    ['sheet.css', '.rn-page .rn-glass-button:focus-visible'],
    ['card.css', '.rn-page .rn-qa > button:focus-visible'],
  ])('draws it in white inside the glass in %s', (file, selector) => {
    const { body } = ruleFor(newLookBlocks(), file, selector);
    expect(body).toMatch(/outline-color:\s*#ffffff;/u);
    expect(body).toMatch(/outline-offset:\s*-3px;/u);
  });
});
