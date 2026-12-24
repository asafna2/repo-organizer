import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RichMessage } from './RichMessage';

// D62: GitHub's own labels inside a sentence read in mono bold (<bdi>), and a link can sit in the
// middle of one, so a message can put elements in its {placeholders}.

describe('RichMessage', () => {
  it('puts an element in each placeholder it is given, the text around it as it is', () => {
    const { container } = render(
      <p>
        <RichMessage
          text="Click {button}, choose an expiration, and click {button} again"
          slots={{ button: <bdi>Regenerate token</bdi> }}
        />
      </p>,
    );

    expect(container.textContent).toBe(
      'Click Regenerate token, choose an expiration, and click Regenerate token again',
    );
    expect(container.querySelectorAll('bdi')).toHaveLength(2);
  });

  it('keeps a placeholder it has no element for, and one that names an inherited property', () => {
    const { container } = render(
      <p>
        <RichMessage text="{toString} and {name}: {link}" slots={{ link: <a href="#/x">x</a> }} />
      </p>,
    );

    expect(container.textContent).toBe('{toString} and {name}: x');
    expect(screen.getByRole('link').getAttribute('href')).toBe('#/x');
  });

  it('shows a message without placeholders as plain text', () => {
    const { container } = render(
      <p>
        <RichMessage text="Nothing to fill" slots={{}} />
      </p>,
    );

    expect(container.textContent).toBe('Nothing to fill');
  });
});
