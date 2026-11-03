// The export as the UI runs it (T3.13): read every user record, download the file, then store
// `backup.lastExportAt` (the export itself never writes it). The library's reminder and the
// settings panel share it. A file that cannot be made shows the export's message. Review M6: an
// export time that could not be stored is reported with the result. Review L2, a known limit: the
// download goes through a link click, which tells nothing about a Save As dialog the user cancels
// or a download the browser blocks, so the time is stored once the download was handed to the
// browser. Knowing more needs the downloads permission or showSaveFilePicker (Chromium only, and
// the user activation of the click may run out while the data is read).
import { useCallback, useState } from 'react';
import { browser } from 'wxt/browser';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Clock } from '@/shared/time/clock';
import { exportFileName, exportUserData, serializeExportFile, type ExportError } from './export';
import { exportTooLargeForImport } from './import-limits';
import { saveLastExport } from './last-export';

export interface ExportDeps {
  readonly db?: RepoOrganizerDb;
  /** The extension version written into the file; the manifest's by default. */
  readonly appVersion?: string;
  /** Saves a text file; a download through a temporary link by default. */
  readonly download?: (fileName: string, text: string) => void;
  readonly clock?: Clock;
}

export type ExportPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'working' }
  | {
      readonly kind: 'done';
      readonly fileName: string;
      /** The file is above the import limit: this version cannot import it back. */
      readonly tooLargeForImport: boolean;
      /** Whether `backup.lastExportAt` was stored (the reminder ends only then). */
      readonly lastExportSaved: boolean;
    }
  | { readonly kind: 'failed'; readonly error: ExportError };

/** The version of the running extension, for the file; a stand-in when there is no manifest. */
export function manifestVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '0.0.0';
  }
}

/** Saves `text` as a download named `fileName`, through a temporary object URL. */
export function downloadTextFile(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.setAttribute('href', url);
  anchor.setAttribute('download', fileName);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

export function useExport(deps: ExportDeps) {
  const { db = getDb(), appVersion, download = downloadTextFile, clock } = deps;
  const [phase, setPhase] = useState<ExportPhase>({ kind: 'idle' });

  const run = useCallback(async () => {
    setPhase({ kind: 'working' });
    const options = { appVersion: appVersion ?? manifestVersion(), ...(clock ? { clock } : {}) };
    const file = await exportUserData(db, options);
    if (!file.success) {
      setPhase({ kind: 'failed', error: file.error });
      return;
    }
    const fileName = exportFileName(file.data);
    const text = serializeExportFile(file.data);
    download(fileName, text);
    const saved = await saveLastExport(file.data.exportedAt);
    setPhase({
      kind: 'done',
      fileName,
      tooLargeForImport: exportTooLargeForImport(text),
      lastExportSaved: saved.success,
    });
  }, [db, appVersion, download, clock]);

  return { phase, run };
}
