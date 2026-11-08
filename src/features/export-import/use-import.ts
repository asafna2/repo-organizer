// The import as the UI runs it (T3.13, FR-05): the file's size is checked before it is read, then
// the text is parsed and checked whole (export-file-schema.ts); a refused file stops there and
// nothing is written. A good one shows the preview of the chosen mode, which import-preview.ts
// computes with the same plan the import writes. On confirmation the import takes its backup and
// writes in one transaction, and the result can be undone. Error codes are not listed here: every
// refusal shows `t(messageKey, importErrorParams(...))`, so new codes still get their message.
// Review M1: the preview step carries its mode and Confirm imports in that mode; a preview whose
// mode is no longer the chosen one is made again (Confirm waits for it), and every step is the
// answer to the latest request only, so a slower earlier file or preview never replaces it.
// T5.07: an import or its undo may change follow-up dates, so each one that was written refreshes
// the reminders (the badge and the next alarm) before it reports.
import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshReminders } from '@/features/follow-ups/follow-up-actions';
import { pageReminders, type ReminderRefresh } from '@/features/follow-ups/follow-up-services';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { parseExportFile, type ParsedExportFile } from './export-file-schema';
import { importUserData, undoImport } from './import';
import { NOT_JSON, type ImportError } from './import-errors';
import { importSizeError } from './import-limits';
import { previewImport, type ImportMode, type ImportPreview } from './import-preview';
import { manifestVersion } from './use-export';

export type ImportStep =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'refused'; readonly error: ImportError }
  | {
      readonly kind: 'preview';
      readonly parsed: ParsedExportFile;
      readonly preview: ImportPreview;
      readonly mode: ImportMode;
    }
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
  /** T5.07: refreshed after an import or its undo; the page's reminder scheduler by default. */
  readonly reminders?: ReminderRefresh;
}

async function previewStep(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
): Promise<ImportStep> {
  const preview = await previewImport(db, parsed, mode);
  return preview.success
    ? { kind: 'preview', parsed, preview: preview.data, mode }
    : { kind: 'refused', error: preview.error };
}

/** The step after choosing `file`: the size, the whole file, then the preview in `mode()`. */
async function chosenStep(
  db: RepoOrganizerDb,
  file: File,
  mode: () => ImportMode,
): Promise<ImportStep> {
  const tooLarge = importSizeError(file.size);
  if (tooLarge !== null) {
    return { kind: 'refused', error: tooLarge };
  }
  const text = await readText(file);
  const parsed = text === null ? null : parseExportFile(text);
  if (parsed === null || !parsed.success) {
    return { kind: 'refused', error: parsed?.error ?? NOT_JSON };
  }
  return previewStep(db, parsed.data, mode());
}

/** Runs each request as the latest one: the answer of an older request is dropped. */
function useLatestStep() {
  const [step, setStep] = useState<ImportStep>({ kind: 'idle' });
  const request = useRef(0);
  const run = useCallback(async (first: ImportStep, work?: () => Promise<ImportStep>) => {
    request.current += 1;
    const mine = request.current;
    setStep(first);
    if (work !== undefined) {
      const next = await work();
      if (mine === request.current) {
        setStep(next);
      }
    }
  }, []);
  return { step, run };
}

export function useImport({ db = getDb(), appVersion, reminders }: ImportDeps) {
  const [mode, setModeState] = useState<ImportMode>('merge');
  const chosenMode = useRef<ImportMode>('merge');
  const { step, run } = useLatestStep();

  // A preview of another mode than the chosen one is made again; Confirm waits for it.
  useEffect(() => {
    if (step.kind === 'preview' && step.mode !== mode) {
      void run(step, () => previewStep(db, step.parsed, mode));
    }
  }, [step, mode, db, run]);

  const choose = (file: File): Promise<void> =>
    run({ kind: 'busy' }, () => chosenStep(db, file, () => chosenMode.current));

  const setMode = (next: ImportMode): void => {
    chosenMode.current = next;
    setModeState(next);
  };

  const confirm = async (): Promise<void> => {
    if (step.kind !== 'preview' || step.mode !== mode) {
      return;
    }
    const version = appVersion ?? manifestVersion();
    await run({ kind: 'busy' }, async () => {
      const result = await importUserData(db, step.parsed, step.mode, { appVersion: version });
      if (!result.success) {
        return { kind: 'refused', error: result.error };
      }
      await refreshReminders(reminders ?? pageReminders());
      return { kind: 'done', backupId: result.data.backupId };
    });
  };

  const undo = async (): Promise<void> => {
    if (step.kind === 'done') {
      await run(step, async () => {
        const result = await undoImport(db, step.backupId);
        if (!result.success) {
          return { kind: 'refused', error: result.error };
        }
        await refreshReminders(reminders ?? pageReminders());
        return { kind: 'undone' };
      });
    }
  };

  const cancel = (): void => {
    void run({ kind: 'idle' });
  };

  return { mode, setMode, step, choose, confirm, undo, cancel };
}
