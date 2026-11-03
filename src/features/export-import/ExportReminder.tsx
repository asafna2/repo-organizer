// T3.13: the "no export for 14 days" banner of the library, from `backup.lastExportAt`.
import type { ReactElement } from 'react';
import type { ExportDeps } from './ExportImportPanel';

export interface ExportReminderProps extends ExportDeps {
  /** Whether any live user data exists: without it there is nothing to lose. */
  readonly hasUserData: boolean;
  readonly now: number;
}

export function ExportReminder(props: ExportReminderProps): ReactElement | null {
  throw new Error(`not implemented: ${typeof props}`);
}
