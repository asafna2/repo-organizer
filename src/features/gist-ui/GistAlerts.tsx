// T8.09, SettingsAlerts.dc.html: what the sync stopped on, and what waits.
// - A stopped deletion (status.massDelete): what it would delete, entity by entity, and "Delete
//   and continue", which confirms with its token (gist/confirmMassDelete while on, gist/enable
//   while off); or "Restore from a backup".
// - Notes that wait: too many conflict copies (gist.notice.notesWaiting, plural by the full
//   count), or a gist version this device cannot write back (gist.notice.notesUnwritable).
// - A damaged gist (errors.gist.incomplete): "Try again", or delete it and turn sync on again.
// Each alert is a region named by its heading, so a screen reader can find it.
import { useId, type ReactElement, type ReactNode } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { BUTTON, PRIMARY } from './gist-ui-style';
import { ActionError } from './GistDialogs';
import { CONFLICTS_ROUTE } from './GistSyncOn';

const ENTITIES = [
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'folderItems',
  'links',
  'savedRepos',
  'importBatches',
] as const;

type Entity = (typeof ENTITIES)[number];

function entityKey(name: string): MessageKey {
  return (ENTITIES as readonly string[]).includes(name)
    ? (`gistUi.entity.${name as Entity}` as const)
    : 'gistUi.entity.other';
}

function Alert(props: {
  readonly title: string;
  readonly tone: string;
  readonly titleTone?: string;
  readonly children: ReactNode;
}): ReactElement {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={`flex flex-col gap-4 border-2 p-6 ${props.tone}`}>
      <h3 id={titleId} className={`text-[22px] font-bold ${props.titleTone ?? ''}`}>
        {props.title}
      </h3>
      {props.children}
    </section>
  );
}

export function MassDeleteAlert(props: {
  readonly massDelete: NonNullable<GistStatusView['massDelete']>;
  readonly busy: boolean;
  readonly onConfirm: (token: string) => void;
  readonly onRestore: () => void;
  readonly error: MessageKey | null;
  /** The numbers changed since a confirmation (UI review M3): say so, and ask again. */
  readonly changed?: boolean;
}): ReactElement {
  const { t } = useT();
  const counts = Object.entries(props.massDelete.counts).filter(([, count]) => count > 0);
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  return (
    <Alert
      title={t('gistUi.massDelete.title', { count: total })}
      tone="border-frame bg-sticker-butter text-sticker-ink shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
    >
      <ul className="list-disc ps-6 leading-relaxed">
        {counts.map(([name, count]) => (
          <li key={name}>{t(entityKey(name), { count })}</li>
        ))}
      </ul>
      <p className="text-ink2">{t('gistUi.massDelete.body')}</p>
      <ActionError
        error={props.error ?? (props.changed === true ? 'errors.gist.confirmChanged' : null)}
      />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={props.busy}
          onClick={() => {
            props.onConfirm(props.massDelete.token);
          }}
          className={PRIMARY}
        >
          {t('gistUi.massDelete.confirm')}
        </button>
        <button type="button" onClick={props.onRestore} className={BUTTON}>
          {t('gistUi.menu.restore')}
        </button>
      </div>
    </Alert>
  );
}

export function WaitingNotices(props: {
  readonly status: GistStatusView;
  readonly onNavigate: (route: string) => void;
}): ReactElement | null {
  const { t } = useT();
  const { waitingNoteCount, unwritableNotes } = props.status;
  if (waitingNoteCount === 0 && unwritableNotes.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3">
      {waitingNoteCount === 0 ? null : (
        <div className="flex flex-wrap items-center gap-3.5 border-2 border-frame bg-sticker-orchid px-4.5 py-3.5 text-sticker-ink">
          <strong>{t('gistUi.waiting.count', { count: waitingNoteCount })}</strong>
          <span>{t('gistUi.waiting.why')}</span>
          <span className="flex-auto" />
          <button
            type="button"
            onClick={() => {
              props.onNavigate(CONFLICTS_ROUTE);
            }}
            className={`${BUTTON} font-bold`}
          >
            {t('gistUi.review')}
          </button>
        </div>
      )}
      {unwritableNotes.length === 0 ? null : (
        <p className="border-2 border-frame bg-sticker-peach px-4.5 py-3.5 text-sticker-ink">
          {t('gist.notice.notesUnwritable', { count: unwritableNotes.length })}
        </p>
      )}
    </div>
  );
}

export function DamagedAlert(props: {
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onReset: () => void;
  readonly error: MessageKey | null;
}): ReactElement {
  const { t } = useT();
  return (
    <Alert
      title={t('gistUi.damaged.title')}
      tone="border-[var(--ro-danger-text)] bg-bg"
      titleTone="text-danger"
    >
      <p className="leading-relaxed">{t('gistUi.damaged.body')}</p>
      <ActionError error={props.error} />
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={props.busy} onClick={props.onRetry} className={BUTTON}>
          {t('gistUi.retry')}
        </button>
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onReset}
          className={`${BUTTON} border-[var(--ro-danger-text)] font-bold text-danger`}
        >
          {t('gistUi.damaged.reset')}
        </button>
      </div>
    </Alert>
  );
}
