// The order of the links of one owner (PRD 3.3, T3.17). Each link has a `position`; a move gives
// the moved link a position halfway between its new neighbours, so it rewrites that one record
// only and two devices that move different links merge cleanly (PRD 3.7). When the neighbours are
// too close for a midpoint, the owner's order (at most 50 links) is renumbered in steps. Ties
// fall back to the creation time and then the id, so every device shows the same order.

export const POSITION_STEP = 1024;
/** Below this gap a midpoint is not used and the owner is renumbered. */
export const MIN_POSITION_GAP = 1e-6;

/** What a move needs of a record: folders (P4) use the same positions as links. */
export interface PositionedRecord {
  readonly id: string;
  readonly position: number;
}

export interface LinkOrderFields extends PositionedRecord {
  readonly createdAt: string;
}

export type MovePlan =
  | { readonly kind: 'none' }
  | { readonly kind: 'one'; readonly id: string; readonly position: number }
  | {
      readonly kind: 'renumber';
      readonly positions: readonly { readonly id: string; readonly position: number }[];
    };

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareLinks(a: LinkOrderFields, b: LinkOrderFields): number {
  return (
    a.position - b.position || compareText(a.createdAt, b.createdAt) || compareText(a.id, b.id)
  );
}

/** The links in display order, as a new array. */
export function orderLinks<T extends LinkOrderFields>(links: readonly T[]): readonly T[] {
  return links.toSorted(compareLinks);
}

/** The position of a link added after the ordered links. */
export function positionAtEnd(ordered: readonly Pick<PositionedRecord, 'position'>[]): number {
  const last = ordered.at(-1);
  return last === undefined ? POSITION_STEP : last.position + POSITION_STEP;
}

/** A position between two neighbours (null: the list edge), or null when there is no room. */
function positionBetween(before: number | null, after: number | null): number | null {
  if (before === null) {
    return after === null ? POSITION_STEP : after - POSITION_STEP;
  }
  if (after === null) {
    return before + POSITION_STEP;
  }
  const middle = (before + after) / 2;
  return after - before > MIN_POSITION_GAP && middle > before && middle < after ? middle : null;
}

/** How to move link `id` of the ordered links to `toIndex` (kept in range); null: no such link. */
export function planMove(
  ordered: readonly PositionedRecord[],
  id: string,
  toIndex: number,
): MovePlan | null {
  const from = ordered.findIndex((link) => link.id === id);
  const moving = ordered[from];
  if (moving === undefined) {
    return null;
  }
  const target = Math.min(Math.max(Math.trunc(toIndex), 0), ordered.length - 1);
  if (target === from) {
    return { kind: 'none' };
  }
  const rest = ordered.filter((link) => link.id !== id);
  const position = positionBetween(
    rest[target - 1]?.position ?? null,
    rest[target]?.position ?? null,
  );
  if (position !== null) {
    return { kind: 'one', id, position };
  }
  const reordered = [...rest.slice(0, target), moving, ...rest.slice(target)];
  const positions = reordered.map((link, index) => ({
    id: link.id,
    position: (index + 1) * POSITION_STEP,
  }));
  return { kind: 'renumber', positions };
}
