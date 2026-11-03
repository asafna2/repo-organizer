// T3.13, Phase 3 step 7: the library's reminder to export. It shows when live user data exists
// and `backup.lastExportAt` is missing or 14 days old: there is something to lose and no recent
// copy. "Export now" downloads the file at once, which stores the export time and ends the
// reminder on every page; the link leads to the full panel in the settings.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { exportReminderDue } from './last-export';
import { useExport, type ExportDeps } from './use-export';
import { useLastExport } from './use-last-export';

export interface ExportReminderProps extends ExportDeps {
  /** Whether any live user data exists: without it there is nothing to lose. */
  readonly hasUserData: boolean;
  readonly now: number;
}

export function ExportReminder({
  hasUserData,
  now,
  ...deps
}: ExportReminderProps): ReactElement | null {
  const { t } = useT();
  const last = useLastExport();
  const exporter = useExport(deps);
  if (!hasUserData || last === undefined || !exportReminderDue(last, now)) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-3 border-2 border-frame bg-soft p-4">
      <p className="min-w-0 flex-[1_1_240px] font-bold">
        {t(last === null ? 'export.banner.never' : 'export.banner.stale')}
      </p>
      <button
        type="button"
        onClick={() => void exporter.run()}
        disabled={exporter.phase.kind === 'working'}
        className="min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv"
      >
        {t('export.banner.action')}
      </button>
      <a
        href="#/settings"
        className="min-h-11 content-center font-bold underline underline-offset-3"
      >
        {t('export.banner.more')}
      </a>
      {exporter.phase.kind === 'failed' ? (
        <p role="alert" className="basis-full font-bold text-danger">
          {t(exporter.phase.error.messageKey)}
        </p>
      ) : null}
    </div>
  );
}
