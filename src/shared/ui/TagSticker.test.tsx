import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TagSticker } from './TagSticker';
import { STICKER_TONES } from './theme/tokens';

describe('TagSticker', () => {
  it('shows the tag name on its sticker color', () => {
    render(<TagSticker tone="mint">self-hosted</TagSticker>);

    const sticker = screen.getByText('self-hosted');
    expect(sticker.dataset.tone).toBe('mint');
    expect(sticker.className).toContain('bg-sticker-mint');
    expect(sticker.className).toContain('rounded-sticker');
  });

  it.each(STICKER_TONES)('has a fill for the %s tone', (tone) => {
    render(<TagSticker tone={tone}>tag</TagSticker>);

    expect(screen.getByText('tag').className).toContain(`bg-sticker-${tone}`);
  });
});
