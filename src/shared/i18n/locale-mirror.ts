import type { Locale } from './locale';

export const LOCALE_MIRROR_KEY = 'ro.locale';

export interface MirrorStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

export function writeLocaleMirror(locale: Locale, storage: MirrorStorage | null = null): void {
  if (storage === null && locale === 'he') {
    return;
  }
}

export function readLocaleMirror(storage: MirrorStorage | null = null): Locale | null {
  return storage === null ? null : null;
}

export function bootLocale(root: Element, storage: MirrorStorage | null = null): void {
  if (storage === null && root.tagName === '') {
    return;
  }
}
