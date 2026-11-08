// GitHub's color mode for the injected UI (T7.27, D53, A42): the quiet variant follows the mode
// GitHub puts on <html> (`data-color-mode`: light, dark or auto), never the extension's own theme
// setting (D51). In auto, and whenever the attribute is missing or unknown, the mode follows
// prefers-color-scheme; a missing attribute is reported once, for the Diagnostics screen. A
// switch at run time (GitHub changes the attribute, or the system its scheme) is reported
// without a reload, and only when the mode really changes. Nothing on GitHub's page is changed.
// UI review L13: the setting (or, in auto, the system scheme) picks GitHub's day or night theme,
// and that theme's name decides, since a day theme may be dark (`data-light-theme="dark_dimmed"`).

export type ColorMode = 'light' | 'dark';
export type GitHubColorSetting = 'light' | 'dark' | 'auto';

/** The part of `matchMedia('(prefers-color-scheme: dark)')` the watch uses. */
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

const ATTRIBUTES = ['data-color-mode', 'data-light-theme', 'data-dark-theme'];

function settingOf(value: string | null): GitHubColorSetting | null {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : null;
}

/** The mode of a GitHub theme name (`dark_dimmed`, `light_high_contrast`), or null. */
function themeMode(name: string | null): ColorMode | null {
  if (name?.startsWith('dark') === true) {
    return 'dark';
  }
  return name?.startsWith('light') === true ? 'light' : null;
}

/**
 * The mode GitHub shows now: the theme of the side its attribute picks (the system scheme for
 * auto and when the attribute is missing), or that side when the theme's name says nothing.
 */
export function readGitHubColorMode(root: HTMLElement, scheme: ColorSchemeQuery): ColorModeReading {
  const setting = settingOf(root.getAttribute('data-color-mode'));
  const system: ColorMode = scheme.matches ? 'dark' : 'light';
  const side = setting === 'light' || setting === 'dark' ? setting : system;
  const theme = themeMode(root.getAttribute(`data-${side}-theme`));
  return { mode: theme ?? side, setting };
}

function systemScheme(): ColorSchemeQuery {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

/** Calls `onMode` now and on every change of GitHub's mode; returns a function that stops. */
export function watchGitHubColorMode(
  onMode: (mode: ColorMode) => void,
  deps: ColorModeWatchDeps = {},
): () => void {
  const root = deps.root ?? document.documentElement;
  const scheme = deps.scheme ?? systemScheme();
  let current: ColorMode | null = null;
  let reported = false;
  const check = (): void => {
    const reading = readGitHubColorMode(root, scheme);
    if (reading.setting === null && !reported) {
      reported = true;
      deps.onMissing?.();
    }
    if (reading.mode !== current) {
      current = reading.mode;
      onMode(reading.mode);
    }
  };
  const attributes = new MutationObserver(check);
  attributes.observe(root, { attributes: true, attributeFilter: ATTRIBUTES });
  scheme.addEventListener('change', check);
  check();
  return () => {
    attributes.disconnect();
    scheme.removeEventListener('change', check);
  };
}
