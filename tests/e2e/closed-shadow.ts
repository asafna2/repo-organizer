// The injected UI lives in closed shadow roots (PRD 3.10), which Playwright locators and page
// scripts cannot enter. DevTools can: these helpers read the flat tree through the Chrome DevTools
// Protocol (`DOM.getDocument` with `pierce`), and click like a person, with a real mouse event at
// the element's place on screen, so the click is trusted (`isTrusted`), as the contract demands.
// T7.28: they also read the language of each piece's frame and run a function on its elements.
import type { Page } from '@playwright/test';

interface DomNode {
  readonly nodeType: number;
  readonly nodeName: string;
  readonly nodeValue: string;
  readonly backendNodeId: number;
  readonly attributes?: readonly string[];
  readonly children?: readonly DomNode[];
  readonly shadowRoots?: readonly DomNode[];
}

const HOST_ATTRIBUTE = 'data-repo-organizer';
const TEXT_NODE = 3;

function attribute(node: DomNode, name: string): string | null {
  const attributes = node.attributes ?? [];
  const index = attributes.findIndex((value, at) => at % 2 === 0 && value === name);
  return index < 0 ? null : (attributes[index + 1] ?? null);
}

function inside(node: DomNode): readonly DomNode[] {
  return [...(node.shadowRoots ?? []), ...(node.children ?? [])];
}

function allNodes(node: DomNode): readonly DomNode[] {
  return [node, ...inside(node).flatMap(allNodes)];
}

function textOf(node: DomNode): string {
  return allNodes(node)
    .filter((each) => each.nodeType === TEXT_NODE)
    .map((each) => each.nodeValue)
    .join('');
}

async function documentTree(page: Page): Promise<DomNode> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as {
      readonly root: DomNode;
    };
    return root;
  } finally {
    await cdp.detach();
  }
}

function hostsOf(root: DomNode, kind: string): readonly DomNode[] {
  return allNodes(root).filter((node) => attribute(node, HOST_ATTRIBUTE) === kind);
}

function hasClass(node: DomNode, name: string): boolean {
  return (attribute(node, 'class') ?? '').split(/\s+/u).includes(name);
}

/** The text inside each injected piece of `kind` (badge, toolbar, panel, show), in page order. */
export async function pieceTexts(page: Page, kind: string): Promise<readonly string[]> {
  const root = await documentTree(page);
  return hostsOf(root, kind).map((host) => textOf(host).replace(/[⁨⁩]/gu, ''));
}

export interface PieceFrame {
  readonly lang: string | null;
  readonly dir: string | null;
}

/** T7.28, D53: the `lang` and `dir` of the frame inside each piece of `kind`'s shadow root. */
export async function pieceFrames(page: Page, kind: string): Promise<readonly PieceFrame[]> {
  const root = await documentTree(page);
  return hostsOf(root, kind).map((host) => {
    const frame = inside(host)
      .flatMap(allNodes)
      .find((node) => hasClass(node, 'ro-frame'));
    return {
      lang: frame === undefined ? null : attribute(frame, 'lang'),
      dir: frame === undefined ? null : attribute(frame, 'dir'),
    };
  });
}

/**
 * Runs `fn` on each element with the class `className` inside the pieces of `kind`, through
 * DevTools (closed roots). `fn` is sent as source, so it may use no names from outside itself.
 */
export async function evaluateInPieces<T>(
  page: Page,
  kind: string,
  className: string,
  fn: (element: Element) => T,
): Promise<readonly T[]> {
  const root = await documentTree(page);
  const targets = hostsOf(root, kind)
    .flatMap(inside)
    .flatMap(allNodes)
    .filter((node) => hasClass(node, className));
  const cdp = await page.context().newCDPSession(page);
  try {
    return await Promise.all(
      targets.map(async ({ backendNodeId }) => {
        const { object } = (await cdp.send('DOM.resolveNode', { backendNodeId })) as {
          readonly object: { readonly objectId: string };
        };
        const { result } = (await cdp.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: `function () { return (${fn.toString()})(this); }`,
          returnByValue: true,
        })) as { readonly result: { readonly value: T } };
        return result.value;
      }),
    );
  } finally {
    await cdp.detach();
  }
}

/** Clicks, with the mouse, the button inside an injected piece named by `label` or by its text. */
export async function clickButton(page: Page, label: string): Promise<void> {
  const root = await documentTree(page);
  const button = allNodes(root).find(
    (node) =>
      node.nodeName === 'BUTTON' &&
      (attribute(node, 'aria-label') === label || textOf(node).trim() === label),
  );
  if (button === undefined) {
    throw new Error(`No injected button "${label}".`);
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: button.backendNodeId });
    const { quads } = (await cdp.send('DOM.getContentQuads', {
      backendNodeId: button.backendNodeId,
    })) as { readonly quads: readonly (readonly number[])[] };
    const [quad] = quads;
    if (quad === undefined) {
      throw new Error(`The injected button "${label}" is not on screen.`);
    }
    const x = ((quad[0] ?? 0) + (quad[4] ?? 0)) / 2;
    const y = ((quad[1] ?? 0) + (quad[5] ?? 0)) / 2;
    await page.mouse.click(x, y);
  } finally {
    await cdp.detach();
  }
}
