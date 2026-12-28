// The injected UI lives in closed shadow roots (PRD 3.10), which Playwright locators and page
// scripts cannot enter. DevTools can: these helpers read the flat tree through the Chrome DevTools
// Protocol (`DOM.getDocument` with `pierce`), and click like a person, with a real mouse event at
// the element's place on screen, so the click is trusted (`isTrusted`), as the contract demands.
// T7.28: they also read the language and direction of each piece's frame.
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

/**
 * The text of each element of class `className` inside the pieces of `kind`, in page order, so a
 * spec can match a part exactly. Code review P-L3: in Hebrew "not saved with you" holds "saved
 * with you", so a part of the state line cannot be told by a search in the whole text.
 */
export async function partTexts(
  page: Page,
  kind: string,
  className: string,
): Promise<readonly string[]> {
  const root = await documentTree(page);
  return hostsOf(root, kind)
    .flatMap((host) => inside(host).flatMap(allNodes))
    .filter((node) => hasClass(node, className))
    .map((node) => textOf(node).replace(/[⁨⁩]/gu, '').trim());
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
 * The middle of the button inside an injected piece named by `label` or by its text, on screen.
 * DevTools leaves text nodes of white space alone out of its tree, so a text is read without
 * them: the space of `{t(key)} </span>` is one, and "Note:" touches the note's line (D60).
 */
async function buttonPoint(
  page: Page,
  label: string,
): Promise<{ readonly x: number; readonly y: number }> {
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
    return { x: ((quad[0] ?? 0) + (quad[4] ?? 0)) / 2, y: ((quad[1] ?? 0) + (quad[5] ?? 0)) / 2 };
  } finally {
    await cdp.detach();
  }
}

/** Clicks, with the mouse, the button inside an injected piece named by `label` or by its text. */
export async function clickButton(page: Page, label: string): Promise<void> {
  const { x, y } = await buttonPoint(page, label);
  await page.mouse.click(x, y);
}

/**
 * D60: moves the mouse onto the button named by `label` or by its text, as a person does: the
 * pointer events are trusted. Playwright's own hover is instant, so a spec waits for any intent.
 */
export async function hoverButton(page: Page, label: string): Promise<void> {
  const { x, y } = await buttonPoint(page, label);
  await page.mouse.move(x, y, { steps: 4 });
}

/** D60: whether the first element with `className` in a `kind` piece matches `selector`. */
export async function pieceMatches(
  page: Page,
  kind: string,
  className: string,
  selector: string,
): Promise<boolean> {
  const element = await firstOfClass(page, kind, className);
  const cdp = await page.context().newCDPSession(page);
  try {
    const { object } = (await cdp.send('DOM.resolveNode', {
      backendNodeId: element.backendNodeId,
    })) as { readonly object: { readonly objectId: string } };
    const { result } = (await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration: 'function (selector) { return this.matches(selector); }',
      arguments: [{ value: selector }],
      returnByValue: true,
    })) as { readonly result: { readonly value: boolean } };
    return result.value;
  } finally {
    await cdp.detach();
  }
}

/**
 * Security review LOW-4: the computed values of `properties` on the injected button named by
 * `label` (or by its text), read inside the closed root through DevTools.
 */
export async function buttonStyle(
  page: Page,
  label: string,
  properties: readonly string[],
): Promise<readonly string[]> {
  const root = await documentTree(page);
  const button = allNodes(root).find(
    (node) =>
      node.nodeName === 'BUTTON' &&
      (attribute(node, 'aria-label') === label || textOf(node).trim() === label),
  );
  if (button === undefined) {
    throw new Error(`No injected button "${label}".`);
  }
  return computedOf(page, button, properties);
}

/** The computed values of `properties` on the first element with `className` in a `kind` piece. */
export async function pieceStyle(
  page: Page,
  kind: string,
  className: string,
  properties: readonly string[],
): Promise<readonly string[]> {
  return computedOf(page, await firstOfClass(page, kind, className), properties);
}

async function computedOf(
  page: Page,
  node: DomNode,
  properties: readonly string[],
): Promise<readonly string[]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { object } = (await cdp.send('DOM.resolveNode', {
      backendNodeId: node.backendNodeId,
    })) as { readonly object: { readonly objectId: string } };
    const { result } = (await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration:
        'function (names) { const style = getComputedStyle(this); ' +
        'return names.map((name) => style.getPropertyValue(name)); }',
      arguments: [{ value: properties }],
      returnByValue: true,
    })) as { readonly result: { readonly value: readonly string[] } };
    return result.value;
  } finally {
    await cdp.detach();
  }
}

/** The box of an element on screen, and whether its text is cut (its content is wider). */
export interface InnerBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  readonly cut: boolean;
}

/** The element's own box. */
const ELEMENT_BOX = 'this.getBoundingClientRect()';

/** The box of the element's text and children: where its words are, not how wide it is. */
const CONTENT_BOX =
  '(() => { const range = document.createRange(); range.selectNodeContents(this); ' +
  'return range.getBoundingClientRect(); })()';

async function boxOf(page: Page, node: DomNode, measure = ELEMENT_BOX): Promise<InnerBox> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { object } = (await cdp.send('DOM.resolveNode', {
      backendNodeId: node.backendNodeId,
    })) as { readonly object: { readonly objectId: string } };
    const { result } = (await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration:
        `function () { const box = ${measure}; return { left: box.left, ` +
        'top: box.top, right: box.right, bottom: box.bottom, width: box.width, ' +
        'height: box.height, cut: this.scrollWidth > this.clientWidth + 1 }; }',
      returnByValue: true,
    })) as { readonly result: { readonly value: InnerBox } };
    return result.value;
  } finally {
    await cdp.detach();
  }
}

async function firstOfClass(page: Page, kind: string, className: string): Promise<DomNode> {
  const root = await documentTree(page);
  const [element] = hostsOf(root, kind)
    .flatMap((host) => inside(host).flatMap(allNodes))
    .filter((node) => hasClass(node, className));
  if (element === undefined) {
    throw new Error(`No .${className} in an injected ${kind}.`);
  }
  return element;
}

/** Code review M2 (round 3): the box of the first element with `className` in a `kind` piece. */
export async function pieceBox(page: Page, kind: string, className: string): Promise<InnerBox> {
  return boxOf(page, await firstOfClass(page, kind, className));
}

/**
 * The box of the text inside the first element with `className` in a `kind` piece: an element
 * may span its row while its words stand in the middle of it (2026-12-28, the links of the open
 * panel). It is the laid-out text, including any part that the element cuts off.
 */
export async function pieceTextBox(page: Page, kind: string, className: string): Promise<InnerBox> {
  return boxOf(page, await firstOfClass(page, kind, className), CONTENT_BOX);
}

/** Code review M2 (round 3): the box of the injected button named by `label` or by its text. */
export async function buttonBox(page: Page, label: string): Promise<InnerBox> {
  const root = await documentTree(page);
  const button = allNodes(root).find(
    (node) =>
      node.nodeName === 'BUTTON' &&
      (attribute(node, 'aria-label') === label || textOf(node).trim() === label),
  );
  if (button === undefined) {
    throw new Error(`No injected button "${label}".`);
  }
  return boxOf(page, button);
}

/**
 * Which way each arrow (an svg with `className`) inside the pieces of `kind` points, in page
 * order, by the same rule as direction-checks.ts `pointing`, which runs on each element (T7.28).
 */
export async function pieceArrows(
  page: Page,
  kind: string,
  className: string,
  pointing: (element: Element) => string,
): Promise<readonly string[]> {
  const root = await documentTree(page);
  const arrows = hostsOf(root, kind)
    .flatMap((host) => inside(host).flatMap(allNodes))
    .filter((node) => node.nodeName.toLowerCase() === 'svg' && hasClass(node, className));
  const cdp = await page.context().newCDPSession(page);
  try {
    const sides = arrows.map(async (arrow) => {
      const { object } = (await cdp.send('DOM.resolveNode', {
        backendNodeId: arrow.backendNodeId,
      })) as { readonly object: { readonly objectId: string } };
      const { result } = (await cdp.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: `function () { return (${pointing.toString()})(this); }`,
        returnByValue: true,
      })) as { readonly result: { readonly value: string } };
      return result.value;
    });
    return await Promise.all(sides);
  } finally {
    await cdp.detach();
  }
}

const LABELS = ['aria-label', 'title', 'placeholder', 'alt'] as const;

/** T7.28: the text and labels with a Hebrew letter inside every injected piece. */
export async function piecesInHebrew(page: Page): Promise<readonly string[]> {
  const letter = /[֐-׿יִ-ﭏ]/u;
  const root = await documentTree(page);
  const nodes = allNodes(root)
    .filter((node) => attribute(node, HOST_ATTRIBUTE) !== null)
    .flatMap((host) => inside(host).flatMap(allNodes))
    .filter((node) => attribute(node, 'lang') !== 'he');
  const texts = nodes.flatMap((node) => [
    ...(node.nodeType === TEXT_NODE ? [node.nodeValue] : []),
    ...LABELS.map((name) => attribute(node, name) ?? ''),
  ]);
  return texts.filter((text) => letter.test(text)).map((text) => text.trim().slice(0, 80));
}
