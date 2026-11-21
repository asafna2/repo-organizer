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
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import type { HostRefusal, InjectSurface } from '@/shared/messaging/protocol-inject';
import { sendContentMessage, type SendContent } from './content-send';
import type { ColorMode } from './github-color-mode';
import { MODE_ATTRIBUTE } from './inject-styles';
import { createAutosavePacer, type AutosavePacer } from './note-autosave';
import { createNoteDrafts, type NoteDrafts } from './note-drafts';
import { hostRefusal, hostRefusalOf } from './visibility';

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
  /**
   * Why the person may not see the piece the event came from, or null when they can (UI security
   * review L-2, code review M1).
   */
  readonly refusal: (event: Event) => HostRefusal | null;
  /**
   * D60 (security review M1): why the person may not see `host`, or null; for a check after its
   * event was dispatched (the note card's hover, when its 250ms end).
   */
  readonly refusalOf: (host: HTMLElement | null) => HostRefusal | null;
  readonly now: () => number;
  readonly timeZone: string;
  readonly mode: ModeStore;
  /** Unsaved panel notes per repository (security review M-1). */
  readonly drafts: NoteDrafts;
  /** The tab's share of automatic note writes, under its content-script budget. */
  readonly notePacer: AutosavePacer;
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
    refusal: hostRefusal,
    refusalOf: hostRefusalOf,
    now: () => Date.now(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    mode,
    drafts: createNoteDrafts(),
    notePacer: createAutosavePacer(() => Date.now()),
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

/** Where a refused click shows why (code review M1): the piece's quiet status line. */
export type OnRefused = (error: MessageKey) => void;

/**
 * UI security review L-2: a trusted event on a piece the person can see. The gate of the actions
 * that disclose the repository's data or spend the token: "Show details", "Save in extension"
 * and "Add from <login>". It reads the native event while it is dispatched. Code review M1: a
 * trusted click it refuses is never silent: `onRefused` shows why in the piece, and Diagnostics
 * gets the name of the check (a property name, never a value or a URL).
 */
export function useSeen(
  surface: InjectSurface,
  onRefused: OnRefused,
): (event: SyntheticEvent) => boolean {
  const { trust, refusal, send } = useInjectServices();
  return (event) => {
    if (!trust(event.nativeEvent)) {
      return false;
    }
    const property = refusal(event.nativeEvent);
    if (property === null) {
      return true;
    }
    onRefused('errors.inject.hiddenHost');
    void send('inject/diagnostic', { surface, reason: 'hidden-host', anchor: 'host', property });
    return false;
  };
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
