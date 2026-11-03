export const POSITION_STEP = 1024;
export const MIN_POSITION_GAP = 1e-6;

export interface LinkOrderFields {
  readonly id: string;
  readonly position: number;
  readonly createdAt: string;
}

export type MovePlan =
  | { readonly kind: 'none' }
  | { readonly kind: 'one'; readonly id: string; readonly position: number }
  | {
      readonly kind: 'renumber';
      readonly positions: readonly { readonly id: string; readonly position: number }[];
    };

export function orderLinks<T extends LinkOrderFields>(links: readonly T[]): readonly T[] {
  throw new Error(`not implemented: ${String(links.length)}`);
}

export function positionAtEnd(ordered: readonly LinkOrderFields[]): number {
  throw new Error(`not implemented: ${String(ordered.length)}`);
}

export function planMove(
  ordered: readonly LinkOrderFields[],
  id: string,
  toIndex: number,
): MovePlan | null {
  throw new Error(`not implemented: ${String(ordered.length)} ${id} ${String(toIndex)}`);
}
