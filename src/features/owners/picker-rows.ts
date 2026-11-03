// The rows the owner picker shows (T7.22, D46, FR-19): forks and archived repositories are hidden
// by default, behind a switch, and the picker always shows how many it hides. A pure helper the
// picker (the UI half) calls on the rows of `owner/listRepos`; a row both forked and archived
// counts once as hidden and once in each kind.
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';

export interface PickerRows {
  readonly rows: readonly OwnerRepoRow[];
  /** Rows left out now: 0 when they are shown. */
  readonly hidden: number;
  /** Forks and archived rows among all the rows, shown or not. */
  readonly forks: number;
  readonly archived: number;
}

function isTucked(row: OwnerRepoRow): boolean {
  return row.isFork || row.isArchived;
}

export function visibleRows(rows: readonly OwnerRepoRow[], showHidden: boolean): PickerRows {
  const shown = showHidden ? rows : rows.filter((row) => !isTucked(row));
  return {
    rows: shown,
    hidden: rows.length - shown.length,
    forks: rows.filter((row) => row.isFork).length,
    archived: rows.filter((row) => row.isArchived).length,
  };
}
