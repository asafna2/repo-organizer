// The injected UI lives in closed shadow roots (PRD 3.10), which Playwright locators and page
// scripts cannot enter. DevTools can: these helpers read the flat tree through the Chrome DevTools
// Protocol (`DOM.getDocument` with `pierce`), and click like a person, with a real mouse event at
// the element's place on screen, so the click is trusted (`isTrusted`), as the contract demands.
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

/** The text inside each injected piece of `kind` (badge, toolbar, panel, show), in page order. */
export async function pieceTexts(page: Page, kind: string): Promise<readonly string[]> {
  const root = await documentTree(page);
  return allNodes(root)
    .filter((node) => attribute(node, HOST_ATTRIBUTE) === kind)
    .map((host) => textOf(host).replace(/[⁨⁩]/gu, ''));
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
