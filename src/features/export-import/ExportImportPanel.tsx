// T3.13, FR-05: the backup panel on the settings page. Export downloads every user record as the
// JSON file of export.ts and stores `backup.lastExportAt`; the panel says when the last export
// was. Import (ImportSection.tsx) reads a file with a preview, a backup and an undo. Review M2
// (PRD 3.10, R24): the Export button comes with the warning that the file holds the names of
// private repositories and every link. Review M4: a status region that stays on the page
// announces the export.
import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { DownloadIcon } from '@/shared/ui/icons';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { useNow } from '@/shared/time/use-now';
import { ExportOutcome, exportStatusText } from './ExportOutcome';
import { ImportSection } from './ImportSection';
import { useExport, type ExportDeps } from './use-export';
import { useLastExport } from './use-last-export';

export type { ExportDeps } from './use-export';

function LastExport(): ReactElement {
  const { t, locale } = useT();
  const now = useNow();
  const last = useLastExport();
  const when = last === null || last === undefined ? null : formatRelativeTime(last, now, locale);
  return (
    <p className="text-sm text-ink2">
      {when === null ? t('export.never') : t('export.last', { when })}
    </p>
  );
}

export function ExportImportPanel(props: ExportDeps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const privacyId = useId();
  const exporter = useExport(props);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="font-display text-[26px]">
        {t('export.title')}
      </h2>
      <p className="max-w-[64ch] text-ink2">{t('export.body')}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => void exporter.run()}
          disabled={exporter.phase.kind === 'working'}
          aria-describedby={privacyId}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 border-inv bg-inv px-4 font-bold text-inv"
        >
          <DownloadIcon className="size-[17px]" />
          <span>{t('export.action')}</span>
        </button>
        <LastExport />
        <p id={privacyId} className="max-w-[64ch] basis-full text-sm">
          {t('export.privacy')}
        </p>
      </div>
      <p role="status">{exportStatusText(exporter.phase, t)}</p>
      <ExportOutcome phase={exporter.phase} />
      <ImportSection {...props} />
    </section>
  );
}
