// Mounting the injected UI (T7.08, PRD 3.10). Specified in mount.test.tsx.
import type { ReactNode } from 'react';

/** The light-DOM attribute of every host the injection adds; its value is the piece's kind. */
export const HOST_ATTRIBUTE = 'data-repo-organizer';

export type Placement = 'after' | 'before' | 'prepend';
export type PieceKind = 'badge' | 'toolbar' | 'panel' | 'show';

export interface MountSpec {
  /** Unique per piece on the page; never put in the DOM. */
  readonly key: string;
  readonly kind: PieceKind;
  readonly anchor: Element;
  readonly placement: Placement;
}

export interface MountedPiece {
  readonly host: HTMLElement;
  readonly shadow: ShadowRoot;
}

export interface Mounter {
  readonly mount: (spec: MountSpec, node: ReactNode) => MountedPiece;
  readonly prune: (keep: ReadonlySet<string>) => void;
  readonly clear: () => void;
  readonly keys: () => readonly string[];
}

export interface MounterOptions {
  readonly sheet: CSSStyleSheet;
}

export function createMounter(options: MounterOptions): Mounter {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  return {
    mount: () => ({ host, shadow }),
    prune: () => undefined,
    clear: () => undefined,
    keys: () => (options.sheet.disabled ? [] : ['']),
  };
}
