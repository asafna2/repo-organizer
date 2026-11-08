import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('jsdom test setup', () => {
  it('renders React components into a DOM', () => {
    render(<p>fixture text</p>);

    expect(screen.getByText('fixture text').tagName).toBe('P');
  });

  it('unmounts what the previous test rendered', () => {
    expect(document.body.textContent).toBe('');
  });
});
