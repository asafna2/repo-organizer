import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { LOOK_FOCUS_ATTRIBUTE, moveLookFocus } from './look-focus';
import { LookSwitch } from './LookSwitch';

afterEach(() => {
  moveLookFocus(document.createElement('div'));
});

describe('LookSwitch', () => {
  it('names the other look, in Hebrew and in English (N9)', () => {
    const { unmount } = renderIn(
      'he',
      <LookSwitch look="new" onChange={vi.fn()} place="settings" />,
    );
    expect(screen.getByRole('button').textContent).toBe('חזרה לעיצוב המקורי');
    unmount();

    renderIn('en', <LookSwitch look="original" onChange={vi.fn()} place="settings" />);
    expect(screen.getByRole('button').textContent).toBe(en['look.switch.toNew']);
    expect(en['look.switch.toNew']).toBe('Switch to the new look');
    expect(he['look.switch.toNew']).toBe('מעבר לעיצוב החדש');
  });

  it('asks only for the other look, and for the focus to follow it to the other look', () => {
    const onChange = vi.fn();
    const { unmount } = renderIn(
      'he',
      <LookSwitch look="new" onChange={onChange} place="menu" role="menuitem" />,
    );
    const header = document.createElement('button');
    header.setAttribute(LOOK_FOCUS_ATTRIBUTE, 'header');
    document.body.append(header);

    fireEvent.click(screen.getByRole('menuitem'));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('original');
    unmount();
    expect(moveLookFocus()).toBe(true);
    expect(document.activeElement).toBe(header);
    header.remove();
  });

  it('draws the icon before the label and a detail under it', () => {
    renderIn(
      'he',
      <LookSwitch
        look="new"
        onChange={vi.fn()}
        place="menu"
        icon={<svg data-testid="icon" />}
        detail={<small>{he['look.switch.keeps']}</small>}
      />,
    );

    const button = screen.getByRole('button');
    expect(button.firstElementChild).toBe(screen.getByTestId('icon'));
    expect(button.textContent).toBe(`חזרה לעיצוב המקורי${he['look.switch.keeps']}`);
    expect(button.getAttribute(LOOK_FOCUS_ATTRIBUTE)).toBe('menu');
  });
});
