import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';
import { BRAND_MARK } from './brand-mark-shape';

describe('BrandMark', () => {
  it('is a decorative square in the inverted colors, 38px by default', () => {
    const { container } = render(<BrandMark />);

    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('width')).toBe('38');
    expect(svg?.querySelector('rect')?.getAttribute('class')).toContain('fill-(--ro-inv-bg)');
  });

  it('takes another size', () => {
    const { container } = render(<BrandMark size={24} />);

    expect(container.querySelector('svg')?.getAttribute('height')).toBe('24');
  });

  // Code review L8: one drawing for the mark and the extension icons (scripts/render-icons.ts).
  it('draws the path and the squares of the shared shape', () => {
    const { container } = render(<BrandMark />);

    expect(container.querySelector('path')?.getAttribute('d')).toBe(BRAND_MARK.path);
    const squares = Array.from(container.querySelectorAll('g rect'), (rect) =>
      ['x', 'y', 'width'].map((name) => Number(rect.getAttribute(name))),
    );
    expect(squares).toEqual(BRAND_MARK.squares.map(({ x, y, size }) => [x, y, size]));
  });
});
