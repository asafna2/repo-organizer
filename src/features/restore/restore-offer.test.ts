import { describe, expect, it } from 'vitest';
import { probeAnswer } from '../../../tests/support/restore-ui';
import { createTranslator } from '@/shared/i18n/translate';
import { restoredList, statLabel } from './restore-counts';
import { offersRestore } from './restore-offer';

// D62, R8: a new device offers the restore only when it can take the backup whole: there is one,
// the sync is off and this device holds no data of its own. R7: what came back, in one line.

describe('offersRestore', () => {
  it('offers a backup to a device without data whose sync is off', () => {
    expect(offersRestore(probeAnswer())).toBe(true);
  });

  it.each([
    ['there is no backup', probeAnswer({ backup: null })],
    ['the sync is on', probeAnswer({ syncOn: true })],
    ['the device has data of its own', probeAnswer({ localEmpty: false })],
  ])('offers nothing when %s', (_case, probe) => {
    expect(offersRestore(probe)).toBe(false);
  });
});

describe('restoredList', () => {
  const counts = { tags: 24, notes: 26, links: 16, savedRepos: 68, folders: 1 };

  it('lists the five counts with their plural forms, joined by commas only', () => {
    expect(restoredList(counts, createTranslator('he'))).toBe(
      '24 תגים, 26 הערות, 16 קישורים, 68 ריפוזיטוריז שמורים, תיקייה אחת',
    );
    expect(restoredList(counts, createTranslator('en'))).toBe(
      '24 tags, 26 notes, 16 links, 68 saved repositories, 1 folder',
    );
  });

  it('reads one of each in the singular and keeps a zero', () => {
    const ones = { tags: 1, notes: 1, links: 1, savedRepos: 1, folders: 0 };

    expect(restoredList(ones, createTranslator('he'))).toBe(
      'תג אחד, הערה אחת, קישור אחד, ריפוזיטורי שמור אחד, 0 תיקיות',
    );
  });

  it('writes large counts with the separators of the language', () => {
    const many = { tags: 1234, notes: 0, links: 0, savedRepos: 0, folders: 0 };

    expect(restoredList(many, createTranslator('en'))).toMatch(/^1,234 tags, /u);
  });
});

describe('statLabel', () => {
  it('names what a count counts, in the plural form of the count', () => {
    const t = createTranslator('he');

    expect(statLabel('folders', 1, t)).toBe('תיקייה');
    expect(statLabel('folders', 2, t)).toBe('תיקיות');
    expect(statLabel('savedRepos', 68, t)).toBe('ריפוזיטוריז שמורים');
  });
});
