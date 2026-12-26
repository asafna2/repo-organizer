// Round 26 (S17): the tags' shelf at the top of the library, on the library's own route (the URL
// hash): every tag in view with its count, most used first and none behind "more", a press for
// the tag's view and a second press, or the head's clear, for the library again. The tags are
// one stop of the Tab key, the arrows move between them, and the focus stays on what was pressed
// (review 2), also when a press in a folder draws the library's column anew.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  chipNamed as chip,
  shelfRegion as shelf,
  showShelf as show,
  tagBar,
  tagNames,
  viewsOf,
} from '../../../../tests/support/tag-shelf';
import { plain } from '../../../../tests/support/ui';
import { he } from '@/shared/i18n/he';
import { nextStop } from './TagShelf';

const TWO = viewsOf([
  ['go', 2],
  ['maps', 1],
]);

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('TagShelf', () => {
  it('shows every tag with how many repositories have it, most used first, none behind "more"', () => {
    show(
      viewsOf([
        ['maps', 3],
        ['go', 5],
        ['web', 1],
        ['tiles', 3],
      ]),
    );

    expect(tagNames()).toEqual(['go', 'maps', 'tiles', 'web']);
    expect(plain(chip('go').textContent)).toBe('go 5');
    expect(shelf().querySelector('.rn-shelf-total')?.textContent).toBe('4');
    expect(screen.queryByRole('button', { name: /עוד|פחות/u })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it("shows the tag's repositories on a press, and the library again on a second press", () => {
    show(TWO, '#/?source=starred');

    fireEvent.click(chip('maps'));

    expect(window.location.hash).toBe('#/?tags=t1');
    expect(chip('maps').getAttribute('aria-pressed')).toBe('true');
    expect(chip('go').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip('maps'));

    expect(window.location.hash).toBe('#/');
    expect(chip('maps').getAttribute('aria-pressed')).toBe('false');
  });

  it("moves from one tag's view to another's with one press", () => {
    show(TWO, '#/?tags=t0');

    fireEvent.click(chip('maps'));

    expect(window.location.hash).toBe('#/?tags=t1');
  });

  it('clears the tag filter from its head, the focus going to the tag that was chosen', () => {
    show(TWO, '#/?q=maps&tags=t1');
    const clear = within(shelf()).getByRole('button', { name: he['tags.sidebar.clear'] });
    clear.focus();

    fireEvent.click(clear);

    expect(window.location.hash).toBe('#/?q=maps');
    expect(within(shelf()).queryByRole('button', { name: he['tags.sidebar.clear'] })).toBeNull();
    expect(document.activeElement).toBe(chip('maps'));
  });

  it('moves the focus on from the clear when the chosen tag is not on the shelf (review 2)', () => {
    const clear = (): HTMLElement =>
      within(shelf()).getByRole('button', { name: he['tags.sidebar.clear'] });
    const { unmount } = show(TWO, '#/?tags=t9');
    clear().focus();
    fireEvent.click(clear());
    expect(document.activeElement).toBe(chip('go'));
    unmount();

    show(null, '#/?tags=t1');
    clear().focus();
    fireEvent.click(clear());

    const manage = within(shelf()).getByRole('button', { name: he['look.shelf.manage'] });
    expect(document.activeElement).toBe(manage);
  });

  it('opens the settings from "Manage the tags"', () => {
    const { onManage } = show(TWO);

    fireEvent.click(within(shelf()).getByRole('button', { name: he['look.shelf.manage'] }));

    expect(onManage).toHaveBeenCalledOnce();
  });

  it('says how to add a tag when there is none, and nothing while the library loads', () => {
    const { unmount } = show([]);
    expect(within(shelf()).getByText(he['tags.sidebar.empty'])).toBeTruthy();
    unmount();

    show(null);

    expect(shelf().textContent).not.toContain(he['tags.sidebar.empty']);
    expect(within(shelf()).queryByRole('toolbar')).toBeNull();
  });

  it('counts no repository removed from GitHub', () => {
    show(viewsOf([['go', 3]], [2]));

    expect(plain(chip('go').textContent)).toBe('go 2');
  });
});

describe('TagShelf and the keyboard (review 2, 3)', () => {
  it('puts one tag in the Tab order: the chosen one, else the first', () => {
    const { unmount } = show(TWO);
    expect(chip('go').tabIndex).toBe(0);
    expect(chip('maps').tabIndex).toBe(-1);
    unmount();

    show(TWO, '#/?tags=t1');

    expect(chip('maps').tabIndex).toBe(0);
    expect(chip('go').tabIndex).toBe(-1);
  });

  it('moves the focus along the tags with the arrows, leftwards in Hebrew, and Home and End', () => {
    show(viewsOf(['a', 'b', 'c'].map((name, index) => [name, 3 - index] as const)));
    chip('a').focus();

    fireEvent.keyDown(chip('a'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chip('b'));
    expect(chip('b').tabIndex).toBe(0);
    fireEvent.keyDown(chip('b'), { key: 'End' });
    expect(document.activeElement).toBe(chip('c'));
    fireEvent.keyDown(chip('c'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(chip('b'));
    fireEvent.keyDown(chip('b'), { key: 'Home' });
    expect(document.activeElement).toBe(chip('a'));
    expect(fireEvent.keyDown(chip('a'), { key: 'ArrowDown' })).toBe(true);
    // Alt with an arrow is the browser's Back and Forward.
    expect(fireEvent.keyDown(chip('a'), { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(document.activeElement).toBe(chip('a'));
  });

  it('goes along the line by the direction and stops at both ends', () => {
    expect(nextStop('ArrowRight', 0, 3, false)).toBe(1);
    expect(nextStop('ArrowLeft', 0, 3, false)).toBe(0);
    expect(nextStop('ArrowLeft', 2, 3, true)).toBe(2);
    expect(nextStop('ArrowRight', 2, 3, true)).toBe(1);
    expect(nextStop('Enter', 1, 3, true)).toBeNull();
  });

  it("puts the focus back on the tag pressed in a folder, once the library's column is drawn", () => {
    show(TWO, '#/folders/f1');
    chip('maps').focus();

    fireEvent.click(chip('maps'));

    expect(window.location.hash).toBe('#/?tags=t1');
    expect(document.activeElement).toBe(chip('maps'));
    expect(within(tagBar()).getByRole('button', { pressed: true })).toBe(chip('maps'));
  });

  it('takes no focus when the column is drawn anew by another way', () => {
    const { focusRef } = show(TWO);
    chip('go').focus();
    fireEvent.click(chip('go'));
    expect(focusRef.current).toBeNull();

    act(() => {
      window.history.replaceState(null, '', '#/folders/f1');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(shelf().parentElement?.tagName).toBe('DIV');
    expect(document.activeElement).toBe(document.body);
  });
});
