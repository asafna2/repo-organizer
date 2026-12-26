// T2.19: the settings of an extension page, kept in step with storage.local. The first render uses
// the mirrored theme (theme-boot.js already wrote it to data-theme), so React does not flash the
// default theme while the stored settings load. A change applies at once and is then saved; when
// the save fails, the page shows the error and returns to what is stored. Perf (2026-11-12): the
// first render uses the mirrored language too, and with it the page is `primed`: it may draw
// before the stored settings come (the popup draws its frame at once). D64: the first render uses
// the mirrored look as well, the one theme-boot.js already wrote to data-look. Review K: a read
// that fails keeps what the page has (at the start, the mirrored theme, look and language), and
// a failed change whose read fails too goes back to the settings last read, never the defaults.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { readLocaleMirror } from '@/shared/i18n/locale-mirror';
import { readLookMirror } from '@/shared/ui/look/look-mirror';
import { readThemeMirror } from '@/shared/ui/theme/theme-mirror';
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from './settings-schema';
import { createSettingsStore, type SettingsStore } from './settings-store';

export interface SettingsState {
  readonly settings: Settings;
  /** False until the stored settings have been read once. */
  readonly ready: boolean;
  /** The language is known: mirrored at the start, or read with the stored settings. */
  readonly primed: boolean;
  /** The i18n key of the last failed save, or null. */
  readonly error: MessageKey | null;
  readonly update: (patch: SettingsPatch) => void;
}

interface Start {
  readonly settings: Settings;
  /** The language came from the mirror. */
  readonly mirrored: boolean;
}

function startOf(): Start {
  const locale = readLocaleMirror();
  const theme = readThemeMirror() ?? DEFAULT_SETTINGS.theme;
  const look = readLookMirror() ?? DEFAULT_SETTINGS.look;
  return {
    settings: { ...DEFAULT_SETTINGS, theme, look, locale: locale ?? DEFAULT_SETTINGS.locale },
    mirrored: locale !== null,
  };
}

export function useSettings(store?: SettingsStore): SettingsState {
  const [active] = useState(() => store ?? createSettingsStore());
  const [start] = useState(startOf);
  const [settings, setSettings] = useState<Settings>(start.settings);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  /** The settings last read, seen or saved. */
  const known = useRef<Settings>(start.settings);

  useEffect(() => {
    let live = true;
    // A change seen before the first read finishes is newer than that read (review L4).
    let changed = false;
    const stop = active.watch((next) => {
      if (live) {
        changed = true;
        known.current = next;
        setSettings(next);
      }
    });
    void active.tryLoad().then((loaded) => {
      if (live) {
        if (!changed && loaded !== null) {
          known.current = loaded;
          setSettings(loaded);
        }
        setReady(true);
      }
    });
    return () => {
      live = false;
      stop();
    };
  }, [active]);

  const update = useCallback(
    (patch: SettingsPatch) => {
      setSettings((current) => ({ ...current, ...patch }));
      setError(null);
      void active.save(patch).then(async (result) => {
        if (result.success) {
          known.current = result.data;
          return;
        }
        setError(result.error);
        const stored = await active.tryLoad();
        known.current = stored ?? known.current;
        setSettings(known.current);
      });
    },
    [active],
  );

  return { settings, ready, primed: ready || start.mirrored, error, update };
}
