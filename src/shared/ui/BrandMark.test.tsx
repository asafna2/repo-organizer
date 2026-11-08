import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';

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
});
