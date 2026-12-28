import { describe, expect, it } from 'vitest';
import { LOOKS } from '@/shared/ui/look/look';
import {
  DEFAULT_LIST_MODE,
  DEFAULT_SETTINGS,
  LIST_MODES,
  SETTINGS_KEY,
  parseSettings,
  parseSettingsPatch,
} from './settings-schema';

describe('settings.v1', () => {
  it('lives under settings.v1 with the documented defaults (D8, D51, D52, D64)', () => {
    expect(SETTINGS_KEY).toBe('settings.v1');
    expect(LIST_MODES).toEqual(['cards', 'compact']);
    expect(DEFAULT_LIST_MODE).toBe('cards');
    expect(DEFAULT_SETTINGS).toEqual({
      locale: 'en',
      theme: 'system',
      listMode: 'cards',
      forkTags: true,
      look: 'new',
    });
  });

  it('reads a valid record as it is', () => {
    const stored = {
      locale: 'en',
      theme: 'dark',
      listMode: 'compact',
      forkTags: false,
      look: 'original',
    };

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

    expect(parsed.settings).toEqual({
      locale: 'en',
      theme: 'dark',
      listMode: 'cards',
      forkTags: true,
      look: 'new',
    });
    expect(parsed.invalid).toEqual(['locale', 'listMode']);
  });

  // D63: a record from before the setting shows the original's tags on forks, and so does a bad
  // value of it.
  it('reads the fork tags setting on its own, on when it is missing or bad (D63)', () => {
    expect(parseSettings({ theme: 'dark' }).settings.forkTags).toBe(true);
    expect(parseSettings({ forkTags: false }).settings.forkTags).toBe(false);
    expect(parseSettings({ forkTags: 'no', theme: 'dark' })).toEqual({
      settings: { ...DEFAULT_SETTINGS, theme: 'dark' },
      invalid: ['forkTags'],
    });
  });

  // D64: the new look is the default, so a record from before the setting, and a bad value of
  // it, open in the new look; 'original' is the one stored value that keeps today's look.
  it('reads the look on its own, the new look when it is missing or bad (D64)', () => {
    expect(LOOKS).toEqual(['new', 'original']);
    expect(parseSettings({ theme: 'dark' }).settings.look).toBe('new');
    expect(parseSettings({ look: 'original' }).settings.look).toBe('original');
    expect(parseSettings({ look: 'new' }).settings.look).toBe('new');
    expect(parseSettings({ look: 'retro', listMode: 'compact' })).toEqual({
      settings: { ...DEFAULT_SETTINGS, listMode: 'compact' },
      invalid: ['look'],
    });
    expect(parseSettings({ look: 7 }).invalid).toEqual(['look']);
  });

  it.each([null, 'dark', 7, ['dark']])('falls back to every default for %j', (raw) => {
    expect(parseSettings(raw)).toEqual({
      settings: DEFAULT_SETTINGS,
      invalid: ['locale', 'theme', 'listMode', 'forkTags', 'look'],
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

  it('accepts turning the fork tags off and on (D63)', () => {
    expect(parseSettingsPatch({ forkTags: false })).toEqual({
      success: true,
      data: { forkTags: false },
    });
    expect(parseSettingsPatch({ forkTags: true, theme: 'dark' })).toEqual({
      success: true,
      data: { forkTags: true, theme: 'dark' },
    });
  });

  it('accepts a switch of the look either way (D64)', () => {
    expect(parseSettingsPatch({ look: 'original' })).toEqual({
      success: true,
      data: { look: 'original' },
    });
    expect(parseSettingsPatch({ look: 'new', theme: 'dark' })).toEqual({
      success: true,
      data: { look: 'new', theme: 'dark' },
    });
  });

  it.each([
    { theme: 'neon' },
    { colour: 'red' },
    { forkTags: 'off' },
    { look: 'retro' },
    { look: null },
    null,
    'dark',
  ])('rejects %j', (patch) => {
    expect(parseSettingsPatch(patch)).toEqual({
      success: false,
      error: 'errors.settings.invalid',
    });
  });
});
