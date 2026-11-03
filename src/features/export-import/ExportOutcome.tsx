// What an export said, for the settings panel and the library's reminder alike (T3.13): the
// status text (announced by a region that stays on the page, review M4), a refusal as an alert
// with its parameters (review M6: `{collection}` filled in), and the warnings of a finished
// export: a file too large to import back, and an export time that could not be stored.
import type { ReactElement } from 'react';
import type { Translate, TranslateParams } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import type { ExportError } from './export';
import { MAX_IMPORT_MB } from './export-file-schema';
import { COLLECTION_LABELS } from './import-errors';
import type { ExportPhase } from './use-export';

/** The values of the placeholders of `error.messageKey`. */
export function exportErrorParams(error: ExportError, t: Translate): TranslateParams {
  return error.code === 'invalid-data'
    ? { collection: t(COLLECTION_LABELS[error.collection]) }
    : {};
}

/** The text of the export's status region: working, done, or nothing. */
export function exportStatusText(phase: ExportPhase, t: Translate): string {
  if (phase.kind === 'working') {
    return t('export.working');
  }
  return phase.kind === 'done' ? t('export.done', { file: phase.fileName }) : '';
}

/** Whether a finished export has something the user must still read. */
export function exportNeedsAttention(phase: ExportPhase): boolean {
  return phase.kind === 'done' && (phase.tooLargeForImport || !phase.lastExportSaved);
}

/** The refusal or the warnings of the export, if any. */
export function ExportOutcome({ phase }: { readonly phase: ExportPhase }): ReactElement | null {
  const { t } = useT();
  if (phase.kind === 'failed') {
    return (
      <p role="alert" className="basis-full font-bold text-danger">
        {t(phase.error.messageKey, exportErrorParams(phase.error, t))}
      </p>
    );
  }
  if (phase.kind !== 'done') {
    return null;
  }
  return (
    <>
      {phase.tooLargeForImport ? (
        <p className="basis-full font-bold">
          {t('export.tooLargeForImport', { max: MAX_IMPORT_MB })}
        </p>
      ) : null}
      {phase.lastExportSaved ? null : (
        <p className="basis-full font-bold">{t('export.lastExportNotSaved')}</p>
      )}
    </>
  );
}
