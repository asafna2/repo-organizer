import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIST_MODE,
  DEFAULT_SETTINGS,
  LIST_MODES,
  SETTINGS_KEY,
  parseSettings,
  parseSettingsPatch,
} from './settings-schema';

describe('settings.v1', () => {
  it('lives under settings.v1 with the documented defaults (D51, D52)', () => {
    expect(SETTINGS_KEY).toBe('settings.v1');
    expect(LIST_MODES).toEqual(['cards', 'compact']);
    expect(DEFAULT_LIST_MODE).toBe('cards');
    expect(DEFAULT_SETTINGS).toEqual({ locale: 'he', theme: 'system', listMode: 'cards' });
  });

  it('reads a valid record as it is', () => {
    const stored = { locale: 'en', theme: 'dark', listMode: 'compact' };

    expect(parseSettings(stored)).toEqual({ settings: stored, invalid: [] });
  });

  it('reads nothing stored as the defaults, without reporting a problem', () => {
    expect(parseSettings(undefined)).toEqual({ settings: DEFAULT_SETTINGS, invalid: [] });
  });

  it('fills a missing field with its default, without reporting it', () => {
    expect(parseSettings({ theme: 'light' })).toEqual({
      settings: { ...DEFAULT_SETTINGS, theme: 'light' },
      invalid: [],
    });
  });

  it('falls back to the default for each invalid field and names only those fields', () => {
    const parsed = parseSettings({ locale: 'fr', theme: 'dark', listMode: 42 });

    expect(parsed.settings).toEqual({ locale: 'he', theme: 'dark', listMode: 'cards' });
    expect(parsed.invalid).toEqual(['locale', 'listMode']);
  });

  it.each([null, 'dark', 7, ['dark']])('falls back to every default for %j', (raw) => {
    expect(parseSettings(raw)).toEqual({
      settings: DEFAULT_SETTINGS,
      invalid: ['locale', 'theme', 'listMode'],
    });
  });

  it('ignores keys it does not know', () => {
    expect(parseSettings({ theme: 'dark', future: true }).settings).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'dark',
    });
  });

  it('never reads a value from the prototype', () => {
    const raw: unknown = Object.create({ theme: 'dark' });

    expect(parseSettings(raw)).toEqual({ settings: DEFAULT_SETTINGS, invalid: [] });
  });
});

describe('parseSettingsPatch', () => {
  it('accepts a partial change of known fields', () => {
    expect(parseSettingsPatch({ listMode: 'compact' })).toEqual({
      success: true,
      data: { listMode: 'compact' },
    });
  });

  it.each([{ theme: 'neon' }, { colour: 'red' }, null, 'dark'])('rejects %j', (patch) => {
    expect(parseSettingsPatch(patch)).toEqual({
      success: false,
      error: 'errors.settings.invalid',
    });
  });
});
