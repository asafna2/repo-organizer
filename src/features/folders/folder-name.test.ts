import { describe, expect, it } from 'vitest';
import {
  FOLDER_NAME_MAX,
  cleanFolderName,
  folderNameKey,
  parseFolderName,
  suffixedFolderName,
} from './folder-name';

describe('folder-name: the clean name and its key (FR-18)', () => {
  it('trims, composes and single-spaces the name, and keeps its case', () => {
    expect(cleanFolderName('  Machine \t Learning ')).toBe('Machine Learning');
    expect(cleanFolderName('Café')).toBe('Café');
    expect(cleanFolderName('‏מחקר‎')).toBe('מחקר');
  });

  it('compares names without case, after trim and NFC', () => {
    expect(folderNameKey(' Research ')).toBe(folderNameKey('research'));
    expect(folderNameKey('Café')).toBe(folderNameKey('CAFÉ'));
    expect(folderNameKey('כלים')).toBe('כלים');
    expect(folderNameKey('Tools')).not.toBe(folderNameKey('Tool'));
  });

  it('parses a name, or says why it cannot be used', () => {
    expect(parseFolderName('  Tools ')).toEqual({
      success: true,
      data: { name: 'Tools', key: 'tools' },
    });
    expect(parseFolderName(' ‏ ')).toEqual({ success: false, error: 'empty' });
    expect(parseFolderName('x'.repeat(FOLDER_NAME_MAX + 1))).toEqual({
      success: false,
      error: 'too-long',
    });
    expect(parseFolderName('x'.repeat(FOLDER_NAME_MAX)).success).toBe(true);
  });
});

describe('folder-name: the " (2)" suffix (D42)', () => {
  it('adds " (2)", or the first free number after it', () => {
    expect(suffixedFolderName('Docs', new Set(['docs']))).toBe('Docs (2)');
    expect(suffixedFolderName('Docs', new Set(['docs', 'docs (2)', 'docs (3)']))).toBe('Docs (4)');
  });

  it('cuts a long base so the suffixed name still fits', () => {
    const long = 'n'.repeat(FOLDER_NAME_MAX);

    const suffixed = suffixedFolderName(long, new Set([long]));

    expect(suffixed).toHaveLength(FOLDER_NAME_MAX);
    expect(suffixed.endsWith(' (2)')).toBe(true);
  });
});
