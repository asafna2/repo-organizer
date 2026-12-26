// Round 27: the field of a long tags' shelf. From 25 tags it narrows them as one types, whatever
// the case, and says how many are left; Enter picks the first one left, never ending the filter
// of the chosen one (review 1); Escape, the x or a press shows them all again. Beside the details
// a long shelf keeps a few rows and scrolls.
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chipNamed as chip,
  findField as field,
  many,
  shelfRegion as shelf,
  showShelf as show,
  tagNames,
  viewsOf,
} from '../../../../tests/support/tag-shelf';
import { plain } from '../../../../tests/support/ui';
import { he } from '@/shared/i18n/he';
import { TAG_FIND_FROM } from './TagShelf';

const LONG = viewsOf(many(30));

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('the field of a long tags shelf (round 27)', () => {
  it(`holds the field from ${String(TAG_FIND_FROM)} tags`, () => {
    const { unmount } = show(viewsOf(many(TAG_FIND_FROM - 1)));
    expect(screen.queryByRole('searchbox')).toBeNull();
    unmount();

    show(viewsOf(many(TAG_FIND_FROM)));

    expect(field()).toBeTruthy();
    expect(tagNames()).toHaveLength(TAG_FIND_FROM);
  });

  it('narrows the tags as one types, whatever the case, and says how many are left', () => {
    show(LONG);

    fireEvent.change(field(), { target: { value: 'RE' } });

    expect(tagNames()).toEqual(['React', 'Redis', 'Three.js']);
    expect(plain(shelf().querySelector('.rn-shelf-total')?.textContent)).toBe('3 מתוך 30');
    const status = shelf().querySelector('[role="status"]');
    expect(plain(status?.textContent)).toBe('3 מתוך 30 תגים מתאימים');
    fireEvent.change(field(), { target: { value: 'redis' } });
    expect(plain(status?.textContent)).toBe('תג אחד מתוך 30 מתאים');
  });

  it('says so when no tag matches', () => {
    show(LONG);

    fireEvent.change(field(), { target: { value: 'zz' } });

    expect(within(shelf()).getByText(he['look.shelf.none'])).toBeTruthy();
    expect(within(shelf()).queryByRole('toolbar')).toBeNull();
  });

  it('picks the first tag left on Enter and shows them all again, that one pressed', () => {
    show(LONG);

    fireEvent.change(field(), { target: { value: 're' } });
    fireEvent.keyDown(field(), { key: 'Enter' });

    expect(window.location.hash).toBe('#/?tags=t0');
    expect(field()).toHaveProperty('value', '');
    expect(tagNames()).toHaveLength(30);
    expect(chip('React').getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps the chosen tag on Enter when it is the first one left (review 1)', () => {
    const { focusRef } = show(LONG, '#/?tags=t3');

    fireEvent.change(field(), { target: { value: 'red' } });
    fireEvent.keyDown(field(), { key: 'Enter' });

    expect(window.location.hash).toBe('#/?tags=t3');
    expect(field()).toHaveProperty('value', '');
    expect(chip('Redis').getAttribute('aria-pressed')).toBe('true');
    // No route follows, so no focus is asked of a later shelf (review 3).
    expect(focusRef.current).toBeNull();
  });

  it('leaves an Enter that ends a composition to the field', () => {
    show(LONG);
    fireEvent.change(field(), { target: { value: 're' } });

    expect(fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })).toBe(true);

    expect(window.location.hash).toBe('#/');
    expect(field()).toHaveProperty('value', 're');
  });

  it('does nothing on Enter with the field empty', () => {
    show(LONG);

    fireEvent.keyDown(field(), { key: 'Enter' });

    expect(window.location.hash).toBe('#/');
  });

  it('shows them all again on Escape, and leaves the next Escape to the page', () => {
    show(LONG);
    fireEvent.change(field(), { target: { value: 're' } });

    expect(fireEvent.keyDown(field(), { key: 'Escape' })).toBe(false);

    expect(field()).toHaveProperty('value', '');
    expect(tagNames()).toHaveLength(30);
    expect(fireEvent.keyDown(field(), { key: 'Escape' })).toBe(true);
  });

  it('shows them all again from the x, the focus back in the field', () => {
    show(LONG);
    fireEvent.change(field(), { target: { value: 're' } });

    fireEvent.click(within(shelf()).getByRole('button', { name: he['look.shelf.findClear'] }));

    expect(field()).toHaveProperty('value', '');
    expect(document.activeElement).toBe(field());
    expect(tagNames()).toHaveLength(30);
  });

  it('keeps the tag pressed in a narrowed shelf in sight as every tag shows again', () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    show(LONG);
    fireEvent.change(field(), { target: { value: 're' } });

    fireEvent.click(chip('Three.js'));

    expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
    expect(scrolled.mock.contexts.at(-1)).toBe(chip('Three.js'));
    scrolled.mockRestore();
  });

  it('shows them all again after a press on a tag left', () => {
    show(LONG);
    fireEvent.change(field(), { target: { value: 're' } });

    fireEvent.click(chip('Three.js'));

    expect(window.location.hash).toBe('#/?tags=t7');
    expect(field()).toHaveProperty('value', '');
    expect(tagNames()).toHaveLength(30);
  });

  it('puts the focus back in the field after Enter in a folder', () => {
    show(LONG, '#/folders/f1');
    field().focus();
    fireEvent.change(field(), { target: { value: 'tiles' } });

    fireEvent.keyDown(field(), { key: 'Enter' });

    expect(window.location.hash).toBe('#/?tags=t4');
    expect(document.activeElement).toBe(field());
  });

  it('keeps a long shelf to a few rows beside the details, and a short one whole', () => {
    const { unmount } = show(LONG, '#/', { compact: true });
    expect(shelf().classList.contains('rn-shelf-capped')).toBe(true);
    unmount();

    show(viewsOf(many(TAG_FIND_FROM - 1)), '#/', { compact: true });

    expect(shelf().classList.contains('rn-shelf-capped')).toBe(false);
  });
});
