// D62, R6 (A2-Backup.dc.html): what the backup found in the secret gist holds. When it was last
// saved (day, month and a 24-hour time in the interface language), the five counts of live
// records, and the earlier versions GitHub keeps of the gist, with its page on GitHub. A gist
// with one revision has no earlier version to tell of; an unknown number tells of them without it.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { formatDayMonthTime } from '@/shared/time/day-month';
import { ExternalIcon } from '@/shared/ui/icons';
import { COUNT_KINDS, statLabel } from './restore-counts';
import type { FoundBackupView } from './restore-offer';
import { CARD } from './restore-parts';

function Versions({ backup }: { readonly backup: FoundBackupView }): ReactElement | null {
  const { t } = useT();
  const earlier = backup.revisions === null ? null : backup.revisions - 1;
  const text =
    earlier === null
      ? t('restore.backup.versionsUnknown')
      : earlier > 0
        ? t('restore.backup.versions', { count: earlier })
        : null;
  if (text === null && backup.gistUrl === null) {
    return null;
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-[15px] text-ink2">
      {text === null ? null : <span>{text}</span>}
      {backup.gistUrl === null ? null : (
        <a
          href={backup.gistUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-ink underline underline-offset-3"
        >
          <span>{t('restore.backup.openGist')}</span>
          <ExternalIcon className="size-[14px]" />
          <span className="sr-only">{t('common.newTab')}</span>
        </a>
      )}
    </p>
  );
}

export function BackupCard({ backup }: { readonly backup: FoundBackupView }): ReactElement {
  const { t, locale } = useT();
  const numbers = new Intl.NumberFormat(locale);
  const savedAt = formatDayMonthTime(backup.savedAt, locale);
  return (
    <section aria-label={t('restore.backup.label')} className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="border-2 border-frame px-2 py-0.5 font-mono text-[13px] font-bold tracking-[0.04em]">
          {t('restore.backup.secret')}
        </span>
        <span className="text-[15px] text-ink2">
          {t('restore.backup.savedAt', { date: savedAt })}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-3">
        {COUNT_KINDS.map((kind) => (
          <li key={kind} className="flex min-w-0 flex-col bg-soft px-3.5 py-3">
            <span className="font-display text-[34px] leading-[1.2]">
              {numbers.format(backup.counts[kind])}
            </span>
            <span className="text-ink2">{statLabel(kind, backup.counts[kind], t)}</span>
          </li>
        ))}
      </ul>
      <Versions backup={backup} />
    </section>
  );
}
