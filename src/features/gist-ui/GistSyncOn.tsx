// T8.09, SettingsB.dc.html (on): the sync section while it is on: the status row with "Sync now"
// and "More actions", the notes to review (they lead to their screen), and a failed sync with
// "Try again". The dialogs the menu opens and the alerts come from the section.
import type { ReactElement, ReactNode } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { BUTTON } from './gist-ui-style';
import { ActionError } from './GistDialogs';
import { GistMoreMenu } from './GistMoreMenu';
import { GistStatusRow } from './GistStatusRow';

export const CONFLICTS_ROUTE = '/conflicts';

export interface GistSyncOnProps {
  readonly status: GistStatusView;
  readonly now: number;
  readonly syncing: boolean;
  /** An action is in flight: every action here waits (UI review M2). */
  readonly locked: boolean;
  /** The failure of an action of this view (UI review H2). */
  readonly error: MessageKey | null;
  readonly onSyncNow: () => void;
  readonly onNavigate: (route: string) => void;
  readonly onRestore: () => void;
  readonly onDisable: () => void;
  readonly onDelete: () => void;
  /** The alerts of the state (GistAlerts.tsx), between the status and the notes. */
  readonly alerts?: ReactNode;
}

function ConflictsRow(props: {
  readonly count: number;
  readonly onReview: () => void;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-2 border-frame bg-sticker-orchid px-4.5 py-3.5 text-sticker-ink">
      <strong>{t('gistUi.conflicts.count', { count: props.count })}</strong>
      <span>{t('gistUi.conflicts.why')}</span>
      <span className="flex-auto" />
      <button type="button" onClick={props.onReview} className={`${BUTTON} font-bold`}>
        {t('gistUi.review')}
      </button>
    </div>
  );
}

/** A failed sync, unless an alert of its own says it (the damaged gist, a stopped deletion). */
function ErrorRow(props: {
  readonly status: GistStatusView;
  readonly locked: boolean;
  readonly onRetry: () => void;
}): ReactElement | null {
  const { t } = useT();
  const { lastError } = props.status;
  const own = ['errors.gist.incomplete', 'errors.gist.massDelete', 'errors.gist.confirmChanged'];
  if (lastError === null || own.includes(lastError.messageKey)) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-2 border-[var(--ro-danger-text)] px-4.5 py-3.5">
      <span
        aria-hidden="true"
        className="size-3 rounded-full border-2 border-sticker-ink bg-danger"
      />
      <strong className="text-danger">{t('gistUi.failed')}</strong>
      <span>{t(lastError.messageKey)}</span>
      <span className="flex-auto" />
      <button type="button" disabled={props.locked} onClick={props.onRetry} className={BUTTON}>
        {t('gistUi.retry')}
      </button>
    </div>
  );
}

export function GistSyncOn(props: GistSyncOnProps): ReactElement {
  const { status } = props;
  return (
    <div className="flex flex-col gap-4">
      <GistStatusRow
        status={status}
        now={props.now}
        busy={props.syncing}
        locked={props.locked}
        onSyncNow={props.onSyncNow}
        menu={
          <GistMoreMenu
            gistUrl={status.gistUrl}
            onRestore={props.onRestore}
            onDisable={props.onDisable}
            onDelete={props.onDelete}
            disabled={props.locked}
          />
        }
      />
      <ActionError error={props.error} />
      {status.conflicts > 0 ? (
        <ConflictsRow
          count={status.conflicts}
          onReview={() => {
            props.onNavigate(CONFLICTS_ROUTE);
          }}
        />
      ) : null}
      <ErrorRow status={status} locked={props.locked} onRetry={props.onSyncNow} />
      {props.alerts}
    </div>
  );
}
