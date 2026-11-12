// Mounting the injected UI (T7.08, PRD 3.10). Every piece (a badge, a toolbar, the panel of a
// repository page) lives in its own host element next to a GitHub anchor, inside a closed shadow
// root. The styles reach the root only through adoptedStyleSheets (security review L8: no
// <style>, no <link>, no web_accessible_resources). The host carries one light-DOM attribute
// with the piece's kind and nothing else: no page key, no login (the viewer's login stays out of
// the DOM). Mounting is idempotent by key: a key that is still in the page next to its anchor is
// rendered again in place (security review LOW-1: next to it, not just connected, so a host the
// page moved into a wrapper of its own is replaced); a key whose host GitHub removed (a Turbo or React re-render that
// swapped the card) gets a fresh host, so an SPA navigation never duplicates a badge. Hosts that
// carry the attribute without being ours (an empty copy from a Turbo snapshot) are swept away.
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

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
  /** The closed root: the page cannot reach it, the injection's own code can. */
  readonly shadow: ShadowRoot;
}

export interface Mounter {
  /** Renders `node` as the piece `spec.key`, mounting it first when needed. */
  readonly mount: (spec: MountSpec, node: ReactNode) => MountedPiece;
  /** Removes every piece whose key is not in `keep`, and every host that is not ours. */
  readonly prune: (keep: ReadonlySet<string>) => void;
  /** Removes every piece at once ("hide", or a page without a surface). */
  readonly clear: () => void;
  readonly keys: () => readonly string[];
  /** Whether a mounted host, or the anchor it was placed at, left the page or each other. */
  readonly stale: () => boolean;
  /** Where the piece `key` was placed, or null when it is not mounted (code review M3). */
  readonly slotOf: (key: string) => Pick<MountSpec, 'anchor' | 'placement'> | null;
}

export interface MounterOptions {
  readonly sheet: CSSStyleSheet;
  readonly document?: Document;
}

interface Entry extends MountedPiece {
  readonly anchor: Element;
  readonly placement: Placement;
  readonly kind: PieceKind;
  readonly root: Root;
}

function place(host: HTMLElement, anchor: Element, placement: Placement): void {
  if (placement === 'after') {
    anchor.after(host);
  } else if (placement === 'before') {
    anchor.before(host);
  } else {
    anchor.prepend(host);
  }
}

function adopt(shadow: ShadowRoot, sheet: CSSStyleSheet): void {
  // eslint-disable-next-line functional/immutable-data -- the platform's only way to give a shadow root its styles (L8).
  shadow.adoptedStyleSheets = [sheet];
}

const KEY_EVENTS = ['keydown', 'keypress', 'keyup'] as const;

/**
 * Code review H2: key events are composed, and a document listener sees the host as their target,
 * so GitHub's hotkeys would take the keys typed into our fields. They stop at the shadow root,
 * after React's listener on the container inside it has run.
 */
function isolateKeys(shadow: ShadowRoot): void {
  KEY_EVENTS.forEach((type) => {
    shadow.addEventListener(type, (event) => {
      event.stopPropagation();
    });
  });
}

function createEntry(spec: MountSpec, options: MounterOptions): Entry {
  const doc = options.document ?? document;
  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTRIBUTE, spec.kind);
  const shadow = host.attachShadow({ mode: 'closed' });
  adopt(shadow, options.sheet);
  isolateKeys(shadow);
  const container = doc.createElement('div');
  shadow.append(container);
  place(host, spec.anchor, spec.placement);
  const { anchor, placement, kind } = spec;
  return { host, shadow, anchor, placement, kind, root: createRoot(container) };
}

/**
 * Whether the host still sits where it was placed: beside its anchor (code review L2: with the
 * anchor's parent, so an element GitHub puts between them does not make a fresh host, which would
 * close an open panel and lose its forms), or in it. A host the page moved into a wrapper of its
 * own has another parent (security review LOW-1).
 */
function isBesideAnchor({ host, anchor, placement }: Entry): boolean {
  return placement === 'prepend'
    ? host.parentElement === anchor
    : host.parentElement !== null && host.parentElement === anchor.parentElement;
}

function isInPlace(entry: Entry): boolean {
  return entry.host.isConnected && entry.anchor.isConnected && isBesideAnchor(entry);
}

function remove(entry: Entry): void {
  entry.root.unmount();
  entry.host.remove();
}

export function createMounter(options: MounterOptions): Mounter {
  let entries: ReadonlyMap<string, Entry> = new Map();
  const doc = options.document ?? document;

  const drop = (keep: (key: string) => boolean): void => {
    const gone = [...entries].filter(([key]) => !keep(key));
    entries = new Map([...entries].filter(([key]) => keep(key)));
    gone.forEach(([, entry]) => {
      remove(entry);
    });
  };
  const sweep = (): void => {
    const ours = new Set([...entries.values()].map((entry) => entry.host));
    doc.querySelectorAll<HTMLElement>(`[${HOST_ATTRIBUTE}]`).forEach((host) => {
      if (!ours.has(host)) {
        host.remove();
      }
    });
  };

  return {
    mount: (spec, node) => {
      const known = entries.get(spec.key);
      const entry =
        known !== undefined && known.anchor === spec.anchor && isInPlace(known)
          ? known
          : createEntry(spec, options);
      if (known !== undefined && known !== entry) {
        remove(known);
      }
      entries = new Map([...entries, [spec.key, entry]]);
      entry.root.render(node);
      return { host: entry.host, shadow: entry.shadow };
    },
    prune: (keep) => {
      drop((key) => keep.has(key));
      sweep();
    },
    clear: () => {
      drop(() => false);
      sweep();
    },
    keys: () => [...entries.keys()],
    stale: () => [...entries.values()].some((entry) => !isInPlace(entry)),
    slotOf: (key) => {
      const entry = entries.get(key);
      return entry === undefined ? null : { anchor: entry.anchor, placement: entry.placement };
    },
  };
}
