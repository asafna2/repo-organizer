// @vitest-environment jsdom
// Try-out 2026-11-08, round 2 (#14): the note of the panel and the note preview of a badge take the
// direction of their text, not of their first letter: a Hebrew note that starts with a Latin name
// is right to left, also in the English interface, and the field follows what is typed.
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderInFrame } from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import { RepoPageNote } from './RepoPageNote';
import { NotePreview } from './SummaryParts';

const HEBREW = 'proveskit ב-GitHub הוא ארגון של חלליות קטנות';

describe('the direction of a note on github.com', () => {
  it('lays out the panel note by its text, and follows the typing', () => {
    renderInFrame(
      <RepoPageNote fullName="example-org/toolkit" note={HEBREW} onDetail={() => undefined} />,
    );
    const field = screen.getByRole('textbox', { name: en['inject.note.field'] });
    expect(field.getAttribute('dir')).toBe('rtl');

    fireEvent.change(field, { target: { value: 'An English note now' } });

    expect(field.getAttribute('dir')).toBe('ltr');
  });

  it('lays out the note preview of a badge by its text', () => {
    renderInFrame(<NotePreview text={HEBREW} />);

    expect(screen.getByText(HEBREW).getAttribute('dir')).toBe('rtl');
  });
});
