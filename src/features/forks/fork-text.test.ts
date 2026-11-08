// Round 3, the user's item 17: the words for how a fork stands, the same on the dashboard's cards,
// rows and details and in the injected UI on github.com, in English and Hebrew, with plurals.
import { describe, expect, it } from 'vitest';
import { createTranslator } from '@/shared/i18n/translate';
import { forkStatusText } from './fork-text';

const plain = (text: string) => text.replace(/[⁨⁩]/gu, '');

describe('forkStatusText', () => {
  it.each([
    [{ state: 'identical', aheadBy: 0, behindBy: 0 }, 'Up to date', 'מעודכן'],
    [{ state: 'behind', aheadBy: 0, behindBy: 1 }, 'Behind by 1 commit', 'מאחור בקומיט אחד'],
    [{ state: 'behind', aheadBy: 0, behindBy: 2 }, 'Behind by 2 commits', 'מאחור בשני קומיטים'],
    [{ state: 'behind', aheadBy: 0, behindBy: 12 }, 'Behind by 12 commits', 'מאחור ב-12 קומיטים'],
    [{ state: 'ahead', aheadBy: 3, behindBy: 0 }, 'Ahead by 3 commits', 'לפני ב-3 קומיטים'],
    [
      { state: 'diverged', aheadBy: 2, behindBy: 5 },
      'Diverged: 2 ahead, 5 behind',
      'התפצל: 2 לפני, 5 מאחור',
    ],
  ] as const)('words %o', (fork, english, hebrew) => {
    expect(plain(forkStatusText(createTranslator('en'), fork))).toBe(english);
    expect(plain(forkStatusText(createTranslator('he'), fork))).toBe(hebrew);
  });
});
