// The preview of an owner import (T7.22, T7.23, FR-19, OrgImport.dc.html "Before saving"): what
// `owner/import` in preview mode answered, with nothing written yet: how many will be starred,
// how many saved, how many are already in the library or saved instead of starred, which folder
// is created, or which existing one they are added to (D47), and when the last star should be
// written within the shared budget (PRD 3.8).
import type { ReactElement } from 'react';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import type { ImportPreviewView } from '@/shared/messaging/protocol-owners';
import { formatRelativeTime } from '@/shared/time/relative-time';

export interface ImportPreviewProps {
  readonly preview: ImportPreviewView;
  /** How many repositories the import was asked for. */
  readonly count: number;
  readonly now: number;
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly onBack: () => void;
}

const BUTTON = 'inline-flex min-h-11 cursor-pointer items-center border-2 px-4 font-bold';

/** Where the repositories go: a new folder, the existing one of that name (D47), or none. */
function folderLine(preview: ImportPreviewView, t: Translate): string {
  const [created] = preview.createFolders;
  if (created !== undefined) {
    return t('ownerImport.preview.folder', { name: created });
  }
  return preview.reuseFolder === null
    ? t('ownerImport.preview.noFolder')
    : t('ownerImport.preview.reuseFolder', { name: preview.reuseFolder });
}

function Lines({ preview, now }: Pick<ImportPreviewProps, 'preview' | 'now'>): ReactElement {
  const { t, locale } = useT();
  const { counts } = preview;
  const lines = [
    counts.star > 0 ? t('ownerImport.preview.star', { count: counts.star }) : null,
    counts.save > 0 ? t('ownerImport.preview.save', { count: counts.save }) : null,
    counts.skipped > 0 ? t('ownerImport.preview.skipped', { count: counts.skipped }) : null,
    counts.downgraded > 0
      ? t('ownerImport.preview.downgraded', { count: counts.downgraded })
      : null,
    folderLine(preview, t),
    preview.estimatedDoneAt === null
      ? null
      : t('ownerImport.preview.estimate', {
          time: formatRelativeTime(preview.estimatedDoneAt, now, locale) ?? '',
        }),
  ].filter((line): line is string => line !== null);
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

export function ImportPreview(props: ImportPreviewProps): ReactElement {
  const { t } = useT();
  return (
    <section className="flex flex-col gap-3 border-[1.5px] border-frame bg-card p-4">
      <h2 className="font-display text-[19px] font-normal">{t('ownerImport.previewTitle')}</h2>
      <Lines preview={props.preview} now={props.now} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onConfirm}
          className={`${BUTTON} border-inv bg-inv text-inv disabled:cursor-wait`}
        >
          {t('ownerImport.confirm', { count: props.count })}
        </button>
        <button
          type="button"
          onClick={props.onBack}
          className={`${BUTTON} border-frame bg-bg text-ink`}
        >
          {t('ownerImport.back')}
        </button>
      </div>
    </section>
  );
}
