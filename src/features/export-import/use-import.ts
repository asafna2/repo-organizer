// The import as the UI runs it (T3.13, FR-05): the file's size is checked before it is read, then
// the text is parsed and checked whole (export-file-schema.ts); a refused file stops there and
// nothing is written. A good one shows the preview of the chosen mode, which import-preview.ts
// computes with the same plan the import writes. On confirmation the import takes its backup and
// writes in one transaction, and the result can be undone. Error codes are not listed here: every
// refusal shows `t(messageKey, importErrorParams(...))`, so new codes still get their message.
import { useState } from 'react';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { MAX_IMPORT_MB, parseExportFile, type ParsedExportFile } from './export-file-schema';
import { importUserData, undoImport } from './import';
import { NOT_JSON, tooLarge, type ImportError } from './import-errors';
import { previewImport, type ImportMode, type ImportPreview } from './import-preview';
import { manifestVersion } from './use-export';

const BYTES_PER_MB = 1024 * 1024;

export type ImportStep =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'refused'; readonly error: ImportError }
  | { readonly kind: 'preview'; readonly parsed: ParsedExportFile; readonly preview: ImportPreview }
  | { readonly kind: 'done'; readonly backupId: string }
  | { readonly kind: 'undone' };

async function readText(file: File): Promise<string | null> {
  try {
    return await file.text();
  } catch {
    return null;
  }
}

export interface ImportDeps {
  readonly db?: RepoOrganizerDb;
  readonly appVersion?: string;
}

async function previewStep(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
): Promise<ImportStep> {
  const preview = await previewImport(db, parsed, mode);
  return preview.success
    ? { kind: 'preview', parsed, preview: preview.data }
    : { kind: 'refused', error: preview.error };
}

/** The step after choosing `file`: the size first, then the whole file, then the preview. */
async function chosenStep(db: RepoOrganizerDb, file: File, mode: ImportMode): Promise<ImportStep> {
  if (file.size > MAX_IMPORT_MB * BYTES_PER_MB) {
    return { kind: 'refused', error: tooLarge(MAX_IMPORT_MB) };
  }
  const text = await readText(file);
  const parsed = text === null ? null : parseExportFile(text);
  if (parsed === null || !parsed.success) {
    return { kind: 'refused', error: parsed?.error ?? NOT_JSON };
  }
  return previewStep(db, parsed.data, mode);
}

export function useImport({ db = getDb(), appVersion }: ImportDeps) {
  const [mode, setModeState] = useState<ImportMode>('merge');
  const [step, setStep] = useState<ImportStep>({ kind: 'idle' });

  const showPreview = async (parsed: ParsedExportFile, nextMode: ImportMode): Promise<void> => {
    setStep(await previewStep(db, parsed, nextMode));
  };

  const choose = async (file: File): Promise<void> => {
    setStep({ kind: 'busy' });
    setStep(await chosenStep(db, file, mode));
  };

  const setMode = (next: ImportMode): void => {
    setModeState(next);
    if (step.kind === 'preview') {
      void showPreview(step.parsed, next);
    }
  };

  const confirm = async (): Promise<void> => {
    if (step.kind !== 'preview') {
      return;
    }
    setStep({ kind: 'busy' });
    const version = appVersion ?? manifestVersion();
    const result = await importUserData(db, step.parsed, mode, { appVersion: version });
    setStep(
      result.success
        ? { kind: 'done', backupId: result.data.backupId }
        : { kind: 'refused', error: result.error },
    );
  };

  const undo = async (): Promise<void> => {
    if (step.kind === 'done') {
      const result = await undoImport(db, step.backupId);
      setStep(result.success ? { kind: 'undone' } : { kind: 'refused', error: result.error });
    }
  };

  const cancel = (): void => {
    setStep({ kind: 'idle' });
  };

  return { mode, setMode, step, choose, confirm, undo, cancel };
}
