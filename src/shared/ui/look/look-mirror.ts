// D64: the look, mirrored to localStorage as the theme and the language are
// (shared/ui/theme/theme-mirror.ts, shared/i18n/locale-mirror.ts), so theme-boot.js (an external
// script in <head>, since MV3 forbids inline scripts) writes data-look before the first paint.
// The settings store writes it whenever it reads, saves or sees the stored look. Without a usable
// mirror the default applies, the new look, which is what a fresh profile reads too. Storage
// access can throw (blocked site data), so every access is guarded (page-storage.ts).
import { pageStorage, type MirrorStorage } from '@/shared/page-storage';
import { applyLook, DEFAULT_LOOK, isLook, type Look } from './look';

export const LOOK_MIRROR_KEY = 'ro.look';

export function writeLookMirror(look: Look, storage: MirrorStorage | null = pageStorage()): void {
  try {
    storage?.setItem(LOOK_MIRROR_KEY, look);
  } catch {
    // Blocked storage only costs the right look at the first paint; the stored setting applies.
  }
}

/** The mirrored look, or null when none is stored, readable or valid. */
export function readLookMirror(storage: MirrorStorage | null = pageStorage()): Look | null {
  try {
    const value = storage?.getItem(LOOK_MIRROR_KEY) ?? null;
    return isLook(value) ? value : null;
  } catch {
    return null;
  }
}

/** Writes data-look from the mirrored look, or the default (the new look) without one. */
export function bootLook(root: Element, storage: MirrorStorage | null = pageStorage()): void {
  applyLook(readLookMirror(storage) ?? DEFAULT_LOOK, root);
}
