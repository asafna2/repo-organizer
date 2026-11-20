// UI review M8: the rest of the state the background gives, in the look of the alert rows (no new
// design): the folders the merges repaired, a one-time notice until "Got it" (gist/dismissNotice);
// the data near the size the gist allows; other sync gists on the account; and, in one small grey
// line, dates set to now and records of the gist kept aside as they were.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { BUTTON } from './gist-ui-style';

const ROW =
  'flex flex-wrap items-center gap-3.5 border-2 border-frame bg-sticker-butter px-4.5 py-3.5 text-sticker-ink';

export function GistStateNotices(props: {
  readonly status: GistStatusView;
  readonly locked: boolean;
  readonly onDismiss: () => void;
}): ReactElement {
  const { t } = useT();
  const { status } = props;
  const quiet = [
    status.clampedRecords > 0 ? t('gist.notice.clamped', { count: status.clampedRecords }) : '',
    status.skippedRecords > 0 ? t('gistUi.skipped', { count: status.skippedRecords }) : '',
  ].filter((text) => text !== '');
  return (
    <>
      {status.repairNotice === null ? null : (
        <div className={ROW}>
          <p className="flex-1">
            {t('gist.notice.treeRepaired', { count: status.repairNotice.count })}
          </p>
          <button
            type="button"
            disabled={props.locked}
            onClick={props.onDismiss}
            className={BUTTON}
          >
            {t('gistUi.dismiss')}
          </button>
        </div>
      )}
      {status.nearLimit ? <p className={ROW}>{t('gist.notice.sizeNear')}</p> : null}
      {status.duplicateGists > 0 ? (
        <p className={ROW}>{t('gist.notice.duplicates', { count: status.duplicateGists })}</p>
      ) : null}
      {quiet.length === 0 ? null : <p className="text-[13px] text-ink2">{quiet.join(' ')}</p>}
    </>
  );
}
