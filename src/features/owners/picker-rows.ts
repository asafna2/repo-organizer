// The rows the owner picker shows (T7.22, D46). Stub: specified by import-handlers.test.ts.
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';

export interface PickerRows {
  readonly rows: readonly OwnerRepoRow[];
  readonly hidden: number;
  readonly forks: number;
  readonly archived: number;
}

export const visibleRows: (rows: readonly OwnerRepoRow[], showHidden: boolean) => PickerRows = (
  rows,
) => ({ rows, hidden: 0, forks: 0, archived: 0 });
