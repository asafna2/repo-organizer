// GitHub's color mode for the injected UI (T7.27). Stub: specified by github-color-mode.test.ts.

export type ColorMode = 'light' | 'dark';
export type GitHubColorSetting = 'light' | 'dark' | 'auto';

export interface ColorSchemeQuery {
  readonly matches: boolean;
  readonly addEventListener: (type: 'change', listener: () => void) => void;
  readonly removeEventListener: (type: 'change', listener: () => void) => void;
}

export interface ColorModeReading {
  readonly mode: ColorMode;
  /** What GitHub's attribute says; null when it is missing or unknown. */
  readonly setting: GitHubColorSetting | null;
}

export interface ColorModeWatchDeps {
  readonly root?: HTMLElement;
  readonly scheme?: ColorSchemeQuery;
  /** Called once when GitHub's attribute is missing (a diagnostics record). */
  readonly onMissing?: () => void;
}

export const readGitHubColorMode: (
  root: HTMLElement,
  scheme: ColorSchemeQuery,
) => ColorModeReading = () => ({ mode: 'light', setting: null });
export const watchGitHubColorMode: (
  onMode: (mode: ColorMode) => void,
  deps?: ColorModeWatchDeps,
) => () => void = () => () => undefined;
