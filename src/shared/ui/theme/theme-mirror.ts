// T2.19: the no-flash theme mirror in localStorage, read before first paint.
import type { ThemeSetting } from './theme';

export const THEME_MIRROR_KEY = 'ro.theme';

export interface MirrorStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

export function writeThemeMirror(setting: ThemeSetting, storage?: MirrorStorage | null): void {
  throw new Error(`not implemented: ${setting} ${typeof storage}`);
}

export function readThemeMirror(storage?: MirrorStorage | null): ThemeSetting | null {
  throw new Error(`not implemented: ${typeof storage}`);
}

export function bootTheme(
  root: Element,
  storage?: MirrorStorage | null,
  prefersDark?: () => boolean,
): void {
  throw new Error(`not implemented: ${typeof root} ${typeof storage} ${typeof prefersDark}`);
}
