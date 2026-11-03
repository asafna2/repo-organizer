export const CARD_HEIGHT = 292;
export const CARD_GAP = 18;
export const CARD_MIN_WIDTH = 300;

export interface NavContext {
  readonly count: number;
  readonly columns: number;
  readonly rtl: boolean;
  readonly pageRows: number;
}

export function columnsFor(width: number): number {
  throw new Error(`not implemented: ${String(width)}`);
}

export function cardWidth(width: number, columns: number): number {
  throw new Error(`not implemented: ${String(width)} ${String(columns)}`);
}

export function nextFocusIndex(key: string, index: number, context: NavContext): number | null {
  throw new Error(`not implemented: ${key} ${String(index)} ${typeof context}`);
}
