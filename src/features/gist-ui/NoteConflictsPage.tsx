// T8.09 (T8.05), as in ConflictsA.dc.html: the notes to review. The header holds the title and
// the counter ("1 of 2", out of every copy waiting), then a line on what happened, then the copy
// in its framed card (ConflictCard.tsx), and Previous and Next at the two ends. After each
// resolution a status region says how many are left, and the next copy's heading takes the
// focus. With none left, a dashed box says so and leads back to the settings. A read that has not
// come says "Loading…"; one that failed says why with "Try again". Texts are shown as text only.
import { useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { ConflictCard } from './ConflictCard';
import { BUTTON, PRIMARY } from './gist-ui-style';
import { ActionError } from './GistDialogs';
import { useNoteConflicts } from './use-note-conflicts';

export interface NoteConflictsPageProps {
  readonly onNavigate: (route: string) => void;
}

/** The list before it comes: loading, or why it failed with "Try again" (UI review M4). */
function Unread(props: {
  readonly error: MessageKey | null;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useT();
  return props.error === null ? (
    <p>{t('gistUi.loading')}</p>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <ActionError error={props.error} />
      <button type="button" onClick={props.onRetry} className={BUTTON}>
        {t('gistUi.retry')}
      </button>
    </div>
  );
}

function Pager(props: {
  readonly index: number;
  readonly count: number;
  readonly onMove: (index: number) => void;
}): ReactElement {
  const { t } = useT();
  return (
    <nav aria-label={t('gistUi.notes.title')} className="flex justify-between gap-3">
      {(['previous', 'next'] as const).map((way) => (
        <button
          key={way}
          type="button"
          disabled={way === 'previous' ? props.index === 0 : props.index >= props.count - 1}
          onClick={() => {
            props.onMove(props.index + (way === 'previous' ? -1 : 1));
          }}
          className={BUTTON}
        >
          {t(way === 'previous' ? 'gistUi.notes.previous' : 'gistUi.notes.next')}
        </button>
      ))}
    </nav>
  );
}

function Empty({ onNavigate }: NoteConflictsPageProps): ReactElement {
  const { t } = useT();
  return (
    <section className="flex flex-col items-center gap-3 border-2 border-dashed border-frame p-5 text-center">
      <p className="text-ink2">{t('gistUi.notes.empty')}</p>
      <button
        type="button"
        onClick={() => {
          onNavigate('/settings');
        }}
        className={PRIMARY}
      >
        {t('gistUi.notes.backToSettings')}
      </button>
    </section>
  );
}

export function NoteConflictsPage({ onNavigate }: NoteConflictsPageProps): ReactElement {
  const { t } = useT();
  const now = useNow();
  const conflicts = useNoteConflicts();
  const { list } = conflicts;
  const [index, setIndex] = useState(0);
  const at = Math.min(index, Math.max(0, (list?.length ?? 0) - 1));
  const conflict = list?.[at];
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-7 py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-[32px] leading-[1.1]">{t('gistUi.notes.title')}</h1>
        {conflict === undefined ? null : (
          <span className="font-mono text-[14px] text-ink2">
            {t('gistUi.notes.position', { index: at + 1, total: conflicts.total })}
          </span>
        )}
      </div>
      <p className="leading-relaxed text-ink2">{t('gistUi.notes.intro')}</p>
      <p role="status">
        {conflicts.left === null ? null : t('gistUi.notes.resolved', { count: conflicts.left })}
      </p>
      {list === null ? (
        <Unread error={conflicts.error} onRetry={() => void conflicts.reload()} />
      ) : (
        <ActionError error={conflicts.error} />
      )}
      {list === null ? null : conflict === undefined ? (
        <Empty onNavigate={onNavigate} />
      ) : (
        <>
          <ConflictCard
            key={conflict.id}
            conflict={conflict}
            now={now}
            pending={conflicts.pending}
            onResolve={(id, choice) => {
              void conflicts.resolve(id, choice);
            }}
          />
          <Pager index={at} count={list.length} onMove={setIndex} />
        </>
      )}
    </main>
  );
}
