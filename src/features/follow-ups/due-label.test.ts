import { describe, expect, it } from 'vitest';
import { createTranslator } from '@/shared/i18n/translate';
import { describeDue } from './due-label';

// T5.07 (Main.dc.html): how a follow-up date reads on a chip, in the details pane and in the
// follow-up view. The state follows the groups of due-calc.ts on the fire time: `overdue` once the
// time has come, `today` for the rest of the local day (the only highlighted state, D50) and
// `upcoming` after that. The text counts local calendar days in the zone it is given.
const JERUSALEM = 'Asia/Jerusalem';
const NEW_YORK = 'America/New_York';
// 12:00 in Jerusalem (UTC+2 in November), 05:00 in New York (UTC-5 after the clocks went back).
const NOW = Date.parse('2026-11-03T10:00:00Z');

const tEn = createTranslator('en');
const tHe = createTranslator('he');

function plain(text: string): string {
  return text.replace(/[⁨⁩]/g, '');
}

function inEnglish(iso: string, timeZone = JERUSALEM) {
  const described = describeDue(Date.parse(iso), { now: NOW, timeZone, t: tEn, locale: 'en' });
  return { state: described.state, text: plain(described.text) };
}

describe('describeDue', () => {
  it.each([
    ['2026-11-01T07:00:00Z', 'overdue', '2 days overdue'],
    ['2026-11-02T07:00:00Z', 'overdue', '1 day overdue'],
    ['2026-11-03T07:00:00Z', 'overdue', 'Overdue since 09:00'],
    ['2026-11-03T10:00:00Z', 'overdue', 'Overdue since 12:00'],
    ['2026-11-03T15:30:00Z', 'today', 'Today, 17:30'],
    ['2026-11-03T21:59:00Z', 'today', 'Today, 23:59'],
    ['2026-11-03T22:00:00Z', 'upcoming', 'Tomorrow, 00:00'],
    ['2026-11-04T07:00:00Z', 'upcoming', 'Tomorrow, 09:00'],
    ['2026-11-06T07:00:00Z', 'upcoming', 'In 3 days, 09:00'],
    ['2026-11-16T07:00:00Z', 'upcoming', 'In 13 days, 09:00'],
    ['2026-12-03T07:00:00Z', 'upcoming', 'Dec 3, 09:00'],
    ['2027-01-05T07:00:00Z', 'upcoming', 'Jan 5, 2027, 09:00'],
  ])('reads %s as %s: %s', (iso, state, text) => {
    expect(inEnglish(iso)).toEqual({ state, text });
  });

  it('counts the days and the hours in the zone it is given', () => {
    expect(inEnglish('2026-11-03T15:30:00Z', NEW_YORK)).toEqual({
      state: 'today',
      text: 'Today, 10:30',
    });
    expect(inEnglish('2026-11-03T04:00:00Z', NEW_YORK)).toEqual({
      state: 'overdue',
      text: '1 day overdue',
    });
  });

  it('speaks Hebrew, with the dual forms', () => {
    const he = (iso: string) =>
      plain(
        describeDue(Date.parse(iso), { now: NOW, timeZone: JERUSALEM, t: tHe, locale: 'he' }).text,
      );

    expect(he('2026-11-01T07:00:00Z')).toBe('באיחור יומיים');
    expect(he('2026-10-29T07:00:00Z')).toBe('באיחור של 5 ימים');
    expect(he('2026-11-03T15:30:00Z')).toBe('היום, 17:30');
    expect(he('2026-11-04T07:00:00Z')).toBe('מחר, 09:00');
    expect(he('2026-11-05T07:00:00Z')).toBe('בעוד יומיים, 09:00');
  });
});
