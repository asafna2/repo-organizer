// What every piece of the injected UI shares (T7.08, PRD 3.10): the background messages, the
// trusted-event gate, the clock, and GitHub's color mode. The content script provides the real
// ones; tests provide fakes. Security review contract: every write, token spend and tab open
// runs only from an event the browser marks `isTrusted`, so a synthetic `.click()` by the page
// does nothing. The gate reads the native event, never React's wrapper.
import {
  createContext,
  useContext,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { direction } from '@/shared/i18n/direction';
import type { Locale } from '@/shared/i18n/locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import { sendContentMessage, type SendContent } from './content-send';
import type { ColorMode } from './github-color-mode';
import { MODE_ATTRIBUTE } from './inject-styles';
import { createNoteDrafts, type NoteDrafts } from './note-drafts';
import { isHostShown } from './visibility';

export type Send = SendContent;

/** GitHub's color mode as a tiny store, so every piece follows a change at once. */
export interface ModeStore {
  readonly get: () => ColorMode;
  readonly set: (mode: ColorMode) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface InjectServices {
  readonly send: Send;
  /** Whether the browser made the event (a person), not a page script. */
  readonly trust: (event: Event) => boolean;
  /** Whether the person can see the piece the event came from (UI security review L-2). */
  readonly visible: (event: Event) => boolean;
  readonly now: () => number;
  readonly timeZone: string;
  readonly mode: ModeStore;
  /** Unsaved panel notes per repository (security review M-1: only Save writes). */
  readonly drafts: NoteDrafts;
}

export function createModeStore(initial: ColorMode = 'light'): ModeStore {
  let mode = initial;
  let listeners: readonly (() => void)[] = [];
  return {
    get: () => mode,
    set: (next) => {
      if (next !== mode) {
        mode = next;
        listeners.forEach((listener) => {
          listener();
        });
      }
    },
    subscribe: (listener) => {
      listeners = [...listeners, listener];
      return () => {
        listeners = listeners.filter((other) => other !== listener);
      };
    },
  };
}

export function defaultServices(mode: ModeStore = createModeStore()): InjectServices {
  return {
    send: sendContentMessage,
    trust: (event) => event.isTrusted,
    visible: isHostShown,
    now: () => Date.now(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    mode,
    drafts: createNoteDrafts(),
  };
}

const ServicesContext = createContext<InjectServices | null>(null);

export function useInjectServices(): InjectServices {
  const services = useContext(ServicesContext);
  if (services === null) {
    throw new Error('useInjectServices() must be called inside an <InjectFrame>.');
  }
  return services;
}

/**
 * UI security review L-2: a trusted event on a piece the person can see. The gate of the actions
 * that disclose the repository's data or spend the token: "Show details", "Save in extension"
 * and "Import from <login>". It reads the native event while it is dispatched.
 */
export function useSeen(): (event: SyntheticEvent) => boolean {
  const { trust, visible } = useInjectServices();
  return (event) => trust(event.nativeEvent) && visible(event.nativeEvent);
}

/** Whether a React event came from the person: the gate of every write, spend and tab open. */
export function useTrusted(): (event: SyntheticEvent) => boolean {
  const { trust } = useInjectServices();
  return (event) => trust(event.nativeEvent);
}

export interface InjectFrameProps {
  readonly services: InjectServices;
  readonly locale: Locale;
  readonly children: ReactNode;
}

/**
 * The root of one piece: the services, the extension's language (`lang` and `dir` on this element
 * inside the shadow root, never on GitHub's page, D53) and GitHub's color mode. Security review
 * M-1: never editable, whatever `contenteditable` the page puts on an ancestor of the host.
 */
export function InjectFrame({ services, locale, children }: InjectFrameProps): ReactElement {
  const mode = useSyncExternalStore(services.mode.subscribe, services.mode.get);
  return (
    <ServicesContext value={services}>
      <I18nProvider locale={locale}>
        <div
          className="ro-frame"
          lang={locale}
          dir={direction(locale)}
          contentEditable={false}
          {...{ [MODE_ATTRIBUTE]: mode }}
        >
          {children}
        </div>
      </I18nProvider>
    </ServicesContext>
  );
}
