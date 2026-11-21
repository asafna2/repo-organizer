// T8.09, SettingsB.dc.html (on): one row at the top of the sync section: whether the data is
// synced and when, "Sync now", and "More actions" (GistMoreMenu.tsx). The time is relative ("4
// minutes ago"); the row is not a live region, since it changes every minute.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { PRIMARY } from './gist-ui-style';

export interface GistStatusRowProps {
  readonly status: GistStatusView;
  readonly now: number;
  readonly busy: boolean;
  /** Another action is in flight: "Sync now" waits (UI review M2). */
  readonly locked: boolean;
  readonly onSyncNow: () => void;
  /** The "More actions" menu. */
  readonly menu?: ReactNode;
}

export function GistStatusRow({
  status,
  now,
  busy,
  locked,
  onSyncNow,
  menu,
}: GistStatusRowProps): ReactElement {
  const { t, locale } = useT();
  const running = busy || status.phase === 'running';
  const when =
    status.lastSyncedAt === null ? null : formatRelativeTime(status.lastSyncedAt, now, locale);
  // UI review L4: a failed last sync never reads "Saved to Gist" next to its red dot.
  const failed = status.phase === 'error';
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-2 border-frame px-4.5 py-3.5">
      <span
        aria-hidden="true"
        className={`size-3 rounded-full border-2 border-sticker-ink ${failed ? 'bg-danger' : 'bg-[#2e9d4a]'}`}
      />
      <strong>
        {t(
          running
            ? 'gistUi.status.running'
            : failed
              ? 'gistUi.status.failed'
              : status.lastSyncedAt === null
                ? 'gistUi.status.never'
                : 'gistUi.status.synced',
        )}
      </strong>
      {when === null || running || failed ? null : <span className="text-ink2">{when}</span>}
      <span className="flex-auto" />
      <button type="button" disabled={running || locked} onClick={onSyncNow} className={PRIMARY}>
        {t('gistUi.syncNow')}
      </button>
      {menu}
    </div>
  );
}
