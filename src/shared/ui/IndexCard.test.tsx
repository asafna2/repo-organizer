import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IndexCard } from './IndexCard';

describe('IndexCard', () => {
  it('is named after its mono identifier, which reads left to right', () => {
    render(<IndexCard identifierPrefix="example-org/" identifier="repo-organizer" />);

    const card = screen.getByRole('article', { name: 'example-org/repo-organizer' });
    const heading = within(card).getByRole('heading', { level: 3 });

    expect(heading.textContent).toBe('example-org/repo-organizer');
    expect(heading.querySelector('bdi')?.getAttribute('dir')).toBe('ltr');
  });

  it('shows the strip, the body and the footer', () => {
    render(
      <IndexCard identifier="dotfiles" strip={<span>strip</span>} footer={<span>footer</span>}>
        <p>body</p>
      </IndexCard>,
    );

    const card = screen.getByRole('article', { name: 'dotfiles' });
    expect(within(card).getByText('strip')).toBeDefined();
    expect(within(card).getByText('body')).toBeDefined();
    expect(within(card).getByText('footer')).toBeDefined();
    expect(card.children).toHaveLength(3);
  });

  it('leaves out the footer row when there is no footer', () => {
    render(<IndexCard identifier="dotfiles" strip={<span>strip</span>} />);

    expect(screen.getByRole('article').children).toHaveLength(2);
  });

  it('marks the bulk selection for the highlight, without making the card current', () => {
    render(<IndexCard identifier="repo-organizer" selected strip={<span>strip</span>} />);

    const card = screen.getByRole('article');
    expect(card.dataset.selected).toBe('true');
    expect(card.dataset.hl).toBe('selected-frame');
    expect(screen.getByText('strip').parentElement?.dataset.hl).toBe('selected');
    expect(card.hasAttribute('aria-current')).toBe(false);
  });

  it('marks the card open in the details pane as current, without the highlight', () => {
    render(<IndexCard identifier="repo-organizer" current />);

    const card = screen.getByRole('article');
    expect(card.getAttribute('aria-current')).toBe('true');
    expect(card.hasAttribute('data-selected')).toBe(false);
  });

  it('is neither selected nor current by default', () => {
    render(<IndexCard identifier="repo-organizer" />);

    const card = screen.getByRole('article');
    expect(card.hasAttribute('aria-current')).toBe(false);
    expect(card.hasAttribute('data-selected')).toBe(false);
  });

  it('can be a list item with another heading level', () => {
    render(
      <ul>
        <IndexCard as="li" headingLevel={2} identifier="design-tokens" />
      </ul>,
    );

    expect(screen.getByRole('listitem', { name: 'design-tokens' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('design-tokens');
  });
});
