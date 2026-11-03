// The content script's controller (T7.08, T7.09, T7.27). Specified in injection-app.test.tsx.
import type { AnnotationsClient } from './annotations-client';
import type { ColorMode, ColorModeWatchDeps } from './github-color-mode';
import type { InjectServices } from './inject-services';
import type { SurfaceHandlers } from './inject-router';
import type { Mounter } from './mount';

export interface InjectionAppDeps {
  readonly services?: InjectServices;
  readonly document?: Document;
  readonly mounter?: Mounter;
  readonly client?: AnnotationsClient;
  readonly watchColorMode?: (
    onMode: (mode: ColorMode) => void,
    deps: ColorModeWatchDeps,
  ) => () => void;
}

export interface InjectionApp {
  readonly handlers: SurfaceHandlers;
  readonly viewerLogin: () => string | null;
  readonly settled: () => Promise<void>;
  readonly stop: () => void;
}

export function createInjectionApp(deps: InjectionAppDeps = {}): Promise<InjectionApp | null> {
  return Promise.resolve(deps.document === undefined ? null : null);
}
