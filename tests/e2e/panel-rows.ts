// D60, D65 (2026-12-30): the rows under the head of a repository page's closed panel, the row of
// folders and tags and then the note row, each of a fixed 40px, one after the other inside the
// panel. The host is 8 + 1 + 54 + 1 + 8 = 72px for the head alone (96px of head below 840px:
// 114px), and 40px more for each row, whatever it says.
import type { Page } from '@playwright/test';
import { partTexts, pieceBox, type InnerBox } from './closed-shadow';
import { expect } from './fixtures';

const HEAD_HOST = { wide: 72, narrow: 114 } as const;
const ROW = 40;

/** What a closed panel draws under its head. */
export interface PanelRows {
  /** D60: the note row (a note or links), and its "+N" of links if any. */
  readonly row?: 'note' | 'links' | 'note-and-more';
  /** D65: the row of folders and tags. */
  readonly summary?: true;
}

/** The height of the panel's host, with its head on two lines (`narrow`, below 840px) or one. */
export function hostHeight(rows: PanelRows, narrow: boolean): number {
  return (narrow ? HEAD_HOST.narrow : HEAD_HOST.wide) + rowsOf(rows).length * ROW;
}

/** The classes of the rows the panel draws, in their order. */
function rowsOf(rows: PanelRows): readonly string[] {
  return [
    ...(rows.summary === true ? ['ro-summary-row'] : []),
    ...(rows.row === undefined ? [] : ['ro-note-row']),
  ];
}

/**
 * The review of D65: the state's first part ("In your library") lies whole across the room of the
 * state, which cuts what overflows it.
 */
export async function stateWhole(site: Page): Promise<boolean> {
  const room = await pieceBox(site, 'panel', 'ro-info');
  const first = await pieceBox(site, 'panel', 'ro-state-part');
  return first.left >= room.left - 0.5 && first.right <= room.right + 0.5;
}

export function within(inner: InnerBox, outer: InnerBox): boolean {
  const slack = 0.5;
  return (
    inner.left >= outer.left - slack &&
    inner.right <= outer.right + slack &&
    inner.top >= outer.top - slack &&
    inner.bottom <= outer.bottom + slack
  );
}

/** The panel of `url` draws its rows and no others, each 40px high, under the one above it. */
export async function expectRowBoxes(site: Page, rows: PanelRows, url: string): Promise<void> {
  const drawn = await Promise.all(
    ['ro-summary-row', 'ro-note-row'].map(async (name) =>
      (await partTexts(site, 'panel', name)).length > 0 ? [name] : [],
    ),
  );
  expect(drawn.flat(), `${url}: the rows under the head`).toEqual(rowsOf(rows));
  const panel = await pieceBox(site, 'panel', 'ro-panel');
  const head = await pieceBox(site, 'panel', 'ro-panel-head');
  const boxes = await Promise.all(rowsOf(rows).map((name) => pieceBox(site, 'panel', name)));
  boxes.forEach((box, at) => {
    const above = boxes[at - 1] ?? head;
    expect(Math.round(box.height), `${url}: the height of row ${String(at + 1)}`).toBe(ROW);
    expect(within(box, panel), `${url}: row ${String(at + 1)} inside the panel`).toBe(true);
    expect(box.top, `${url}: row ${String(at + 1)} under the one above`).toBeGreaterThanOrEqual(
      above.bottom - 0.5,
    );
  });
}
