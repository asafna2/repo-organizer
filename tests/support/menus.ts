import { vi } from 'vitest';
import type {
  ListeningMenusApi,
  MenuClickInfo,
  MenusApi,
} from '../../src/features/links/context-menu';

// Fakes of the browser's context menus for the save-as-link tests (T7.18; the user's Errors page,
// 2026-11-12; code review L4 and L6).

/** Menus that apply each call at once and call back at once, recording the calls. */
export function fakeMenus() {
  let seen: readonly string[] = [];
  const menus: MenusApi = {
    removeAll: vi.fn(() => {
      seen = [...seen, 'removeAll'];
      return Promise.resolve();
    }),
    create: vi.fn((properties: { readonly id: string }, onCreated?: () => void) => {
      seen = [...seen, `create:${properties.id}`];
      onCreated?.();
    }),
  };
  return { menus, calls: () => seen };
}

const later = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

export interface BrowserLikeMenusOptions {
  /** Refuse every create. */
  readonly refuseAll?: boolean;
  /** Never answer the first create: its callback is lost. */
  readonly loseFirstAnswer?: boolean;
}

/**
 * Menus that act like Chrome's: each call is applied when it arrives and answered a moment later,
 * an id is taken once, and a refused create shows in lastError only while its callback runs. A
 * refusal nobody read there, or sent without a callback, is what Chrome logs as "Unchecked
 * runtime.lastError"; a callback that throws is what it logs as an error in the response.
 */
export function browserLikeMenus(options: BrowserLikeMenusOptions = {}) {
  let items: readonly string[] = [];
  let calls: readonly string[] = [];
  let unchecked: readonly string[] = [];
  let uncaught: readonly string[] = [];
  let answered = 0;
  let creates = 0;
  let shown: { readonly message: string } | undefined;
  let reads = 0;
  const callBack = (refusal: string | null, onCreated: (() => void) | undefined) => {
    shown = refusal === null ? undefined : { message: refusal };
    const before = reads;
    try {
      onCreated?.();
    } catch (error: unknown) {
      uncaught = [...uncaught, error instanceof Error ? error.message : String(error)];
    }
    unchecked = refusal !== null && reads === before ? [...unchecked, refusal] : unchecked;
    shown = undefined;
    answered += 1;
  };
  const refusalOf = (id: string): string | null => {
    if (options.refuseAll === true) {
      return 'Menus are not available.';
    }
    return items.includes(id) ? `Cannot create item with duplicate id ${id}` : null;
  };
  const menus: MenusApi = {
    removeAll: vi.fn(() => {
      calls = [...calls, 'removeAll'];
      items = [];
      return later();
    }),
    create: vi.fn((properties: { readonly id: string }, onCreated?: () => void) => {
      calls = [...calls, `create:${properties.id}`];
      creates += 1;
      const refusal = refusalOf(properties.id);
      items = refusal === null ? [...items, properties.id] : items;
      if (options.loseFirstAnswer !== true || creates > 1) {
        void later().then(() => {
          callBack(refusal, onCreated);
        });
      }
    }),
  };
  const lastError = () => {
    reads += 1;
    return shown;
  };
  return {
    ...{ menus, lastError, items: () => items, calls: () => calls },
    ...{ answered: () => answered, unchecked: () => unchecked, uncaught: () => uncaught },
  };
}

export type BrowserLikeMenus = ReturnType<typeof browserLikeMenus>;

/** `menus` with an onClicked that keeps its listener, so a test can click the item. */
export function listening(menus: MenusApi) {
  let clicked: ((info: MenuClickInfo, tab?: { readonly title?: string }) => void) | null = null;
  const withClicks: ListeningMenusApi = {
    ...menus,
    onClicked: {
      addListener: (listener) => {
        clicked = listener;
      },
    },
  };
  return { menus: withClicks, click: () => clicked };
}
