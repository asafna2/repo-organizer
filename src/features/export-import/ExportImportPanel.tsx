// T3.13, FR-05: export to a JSON file, and import one with a preview, a backup and an undo.
import type { ReactElement } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Clock } from '@/shared/time/clock';

export interface ExportDeps {
  readonly db?: RepoOrganizerDb;
  /** The extension version written into the file; the manifest's by default. */
  readonly appVersion?: string;
  /** Saves a text file; a download through a temporary link by default. */
  readonly download?: (fileName: string, text: string) => void;
  readonly clock?: Clock;
}

export function ExportImportPanel(props: ExportDeps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
