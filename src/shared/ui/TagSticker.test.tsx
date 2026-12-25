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

  // D63: a tag an own fork shows from its original has a dashed border, and says where from.
  it('draws a dashed border, with a title, for a tag from elsewhere (D63)', () => {
    render(
      <TagSticker tone="mint" dashed title="From the original: example-org/tool">
        tag
      </TagSticker>,
    );

    const sticker = screen.getByText('tag');
    expect(sticker.className).toContain('border-dashed');
    expect(sticker.getAttribute('title')).toBe('From the original: example-org/tool');
  });

  it('keeps the border solid and without a title by default', () => {
    render(<TagSticker tone="mint">tag</TagSticker>);

    expect(screen.getByText('tag').className).not.toContain('border-dashed');
    expect(screen.getByText('tag').hasAttribute('title')).toBe(false);
  });

  it.each(STICKER_TONES)('has a fill for the %s tone', (tone) => {
    render(<TagSticker tone={tone}>tag</TagSticker>);

    expect(screen.getByText('tag').className).toContain(`bg-sticker-${tone}`);
  });
});
