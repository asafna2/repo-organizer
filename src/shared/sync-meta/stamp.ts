import type { IsoDateTime } from '@/shared/db/types';
import { systemClock, type Clock } from '@/shared/time/clock';

export const STAMP_STEP_MS = 1;

export interface Stamper {
  readonly next: (previous?: IsoDateTime | null) => IsoDateTime;
}

export function nextStamp(
  now: number,
  known: readonly (IsoDateTime | null | undefined)[] = [],
): IsoDateTime {
  throw new Error(`not implemented: ${typeof now} ${typeof known}`);
}

export function createStamper(
  clock: Clock = systemClock,
  seed: IsoDateTime | null = null,
): Stamper {
  throw new Error(`not implemented: ${typeof clock} ${typeof seed}`);
}
