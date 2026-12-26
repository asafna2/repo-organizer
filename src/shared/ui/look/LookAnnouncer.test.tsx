import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderIn } from '../../../../tests/support/ui';
import { he } from '@/shared/i18n/he';
import { LOOK_FOCUS_ATTRIBUTE, requestLookFocus } from './look-focus';
import { LookAnnouncer } from './LookAnnouncer';

describe('LookAnnouncer', () => {
  it('says nothing for the first look of the page', () => {
    renderIn('he', <LookAnnouncer look="new" />);

    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('says which look is on after a switch and moves the focus into it', () => {
    const { rerender } = renderIn('he', <LookAnnouncer look="new" />);
    const menu = document.createElement('button');
    menu.setAttribute(LOOK_FOCUS_ATTRIBUTE, 'header');
    document.body.append(menu);
    requestLookFocus('menu');

    rerender(<LookAnnouncer look="original" />);

    expect(screen.getByRole('status').textContent).toBe(he['look.switched.original']);
    expect(document.activeElement).toBe(menu);

    rerender(<LookAnnouncer look="new" />);
    expect(screen.getByRole('status').textContent).toBe(he['look.switched.new']);
    menu.remove();
  });
});
