// T3.13, Phase 3 step 7: the library's reminder to export. It shows when live user data exists
// and `backup.lastExportAt` is missing or 14 days old: there is something to lose and no recent
// copy. "Export now" downloads the file at once, which stores the export time and ends the
// reminder on every page; the link leads to the full panel in the settings. Review M2: it warns
// that the file holds private repository names and every link. Review M6: after "Export now" it
// stays, until closed, while the file is too large to import back or the export time could not
// be stored, and an error shows its parameters. Review M4: a status region that stays on the
// page, even once the banner is gone, announces the export. D62, review F7: while the Gist sync
// works (on, with no error since its last success: review round 2 M2), the backup keeps the
// data, so the due reminder stays quiet (and waits for the Gist state); the status region and the
// banner after "Export now" stay as they are. D64, review H: in the new look it is a raised card,
// its "Export now" a secondary button (no second filled primary on the page), its link a plain one.
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ExportOutcome, exportNeedsAttention, exportStatusText } from './ExportOutcome';
import { exportReminderDue } from './last-export';
import { useExport, type ExportDeps, type ExportPhase } from './use-export';
import { useLastExport } from './use-last-export';

export interface ExportReminderProps extends ExportDeps {
  /** Whether any live user data exists: without it there is nothing to lose. */
  readonly hasUserData: boolean;
  /** Whether the Gist sync keeps the backup (gistBackupWorksOf); null until it is known. */
  readonly gistBackupWorks: boolean | null;
  readonly now: number;
  /** D64: the new look's card. */
  readonly variant?: 'new';
}

const CLASSES = {
  original: {
    banner: 'flex flex-wrap items-center gap-3 border-2 border-frame bg-soft p-4',
    text: 'min-w-0 flex-[1_1_240px] font-bold',
    action: 'min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv',
    more: 'min-h-11 content-center font-bold underline underline-offset-3',
    note: 'basis-full text-sm',
    dismiss: 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink',
  },
  new: {
    banner: 'rn-export',
    text: 'rn-export-text',
    action: 'rn-export-go',
    more: 'rn-export-more',
    note: 'rn-export-note',
    dismiss: 'rn-export-go',
  },
} as const;

type ReminderClasses = (typeof CLASSES)[keyof typeof CLASSES];

function Reminder(props: {
  readonly never: boolean;
  readonly phase: ExportPhase;
  readonly onExport: () => void;
  readonly classes: ReminderClasses;
}): ReactElement {
  const { classes } = props;
  const { t } = useT();
  const privacyId = useId();
  return (
    <div className={classes.banner}>
      <p className={classes.text}>
        {t(props.never ? 'export.banner.never' : 'export.banner.stale')}
      </p>
      <button
        type="button"
        onClick={props.onExport}
        disabled={props.phase.kind === 'working'}
        aria-describedby={privacyId}
        className={classes.action}
      >
        {t('export.banner.action')}
      </button>
      <a href="#/settings" className={classes.more}>
        {t('export.banner.more')}
      </a>
      <p id={privacyId} className={classes.note}>
        {t('export.privacy')}
      </p>
      <ExportOutcome phase={props.phase} />
    </div>
  );
}

export function ExportReminder(props: ExportReminderProps): ReactElement {
  const { hasUserData, gistBackupWorks, now, variant, ...deps } = props;
  const classes = CLASSES[variant ?? 'original'];
  const { t } = useT();
  const last = useLastExport();
  const exporter = useExport(deps);
  const [closed, setClosed] = useState(false);
  const due =
    hasUserData && gistBackupWorks === false && last !== undefined && exportReminderDue(last, now);
  const attention = exportNeedsAttention(exporter.phase) && !closed;
  return (
    <>
      <p role="status" className="sr-only">
        {exportStatusText(exporter.phase, t)}
      </p>
      {attention ? (
        <div className={classes.banner}>
          <ExportOutcome phase={exporter.phase} />
          <button
            type="button"
            onClick={() => {
              setClosed(true);
            }}
            className={classes.dismiss}
          >
            {t('export.banner.dismiss')}
          </button>
        </div>
      ) : null}
      {due && !attention ? (
        <Reminder
          never={last === null}
          phase={exporter.phase}
          classes={classes}
          onExport={() => {
            setClosed(false);
            void exporter.run();
          }}
        />
      ) : null}
    </>
  );
}
