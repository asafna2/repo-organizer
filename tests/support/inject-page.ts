import {
  HOST_ATTRIBUTE,
  createMounter,
  type MountedPiece,
  type Mounter,
} from '../../src/features/inject/mount';
import { githubDomDocument, type GitHubDomFixture } from '../fixtures/github-dom';

// Helpers for tests of the injection on the live test page (code review H1, M1, M2): a mounter
// that remembers each piece's closed root, the fixture swapped in as the page body, and the hosts.

export interface RecordingMounter {
  readonly mounter: Mounter;
  readonly piece: (key: string) => MountedPiece | undefined;
}

export function recordingMounter(doc: Document = document): RecordingMounter {
  const inner = createMounter({ sheet: new CSSStyleSheet(), document: doc });
  let pieces: ReadonlyMap<string, MountedPiece> = new Map();
  const mounter: Mounter = {
    ...inner,
    mount: (spec, node) => {
      const piece = inner.mount(spec, node);
      pieces = new Map([...pieces, [spec.key, piece]]);
      return piece;
    },
  };
  return { mounter, piece: (key) => pieces.get(key) };
}

/** Replaces the body of the test page with the fixture's, as a soft navigation does. */
export function swapBody(fixture: GitHubDomFixture): void {
  document.body.replaceWith(document.importNode(githubDomDocument(fixture).body, true));
}

export function hostsOf(kind?: string, doc: Document = document): readonly HTMLElement[] {
  const selector = kind === undefined ? `[${HOST_ATTRIBUTE}]` : `[${HOST_ATTRIBUTE}="${kind}"]`;
  return Array.from(doc.querySelectorAll<HTMLElement>(selector));
}

/** The button of a closed root whose text is `text`. */
export function buttonIn(root: ShadowRoot | undefined, text: string): HTMLElement {
  const button = Array.from(root?.querySelectorAll('button') ?? []).find(
    (each) => each.textContent.trim() === text,
  );
  if (button === undefined) {
    throw new Error(`No button "${text}" in the piece.`);
  }
  return button;
}
