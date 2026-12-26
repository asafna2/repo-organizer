// D64 (review U): today's always-filled buttons in the bridge are quiet fills with ink text, so
// the new look keeps one filled primary on a screen. A pressed toggle draws its fill with its own
// class (aria-pressed:bg-inv), which these rules do not match, so it keeps its state. The ink text
// stays AA on the quiet fill over the details sheet in both themes.
import { describe, expect, it } from 'vitest';
import { composite, contrastRatio } from '@/shared/ui/theme/contrast';
import { newLookBlocks, ruleFor } from '../../../../tests/support/css-blocks';
import { NEW_LOOK_TOKENS } from '../tokens';

const AA = 4.5;

describe("today's filled buttons in the bridge (review U)", () => {
  it.each(['.rn-bridge button.bg-inv', '.rn-bridge a.bg-inv'])(
    'makes %s a quiet fill with ink text',
    (selector) => {
      const { body } = ruleFor(newLookBlocks(), 'page.css', selector);
      expect(body).toMatch(/--ro-inv-bg:\s*var\(--rn-fill-hi\);/u);
      expect(body).toMatch(/--ro-inv-ink:\s*var\(--rn-ink\);/u);
    },
  );

  it.each(['light', 'dark'] as const)('keeps the text AA on the fill in the %s theme', (theme) => {
    const tokens = NEW_LOOK_TOKENS[theme];
    const fill = composite(tokens.fillHi, tokens.raised);
    expect(contrastRatio(tokens.ink, fill)).toBeGreaterThanOrEqual(AA);
  });
});
