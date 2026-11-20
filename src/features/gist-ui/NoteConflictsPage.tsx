// T8.09 (T8.05): the notes to review, side by side (the approved ConflictsA board): for each
// conflict copy, the note on this device now and the other device's version. "Keep the current
// one", "Take the other one" and "Merge myself" (an editable text, filled with both) resolve it
// through gist/resolveConflict; Previous and Next move between copies. After each resolution a
// status region says how many are left and the focus goes to the next copy's heading. With none
// left, an empty state leads back to the settings. Texts are shown as text, never as HTML.
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';
import type { NoteConflictView } from '@/shared/messaging/protocol-gist';
import { BUTTON, PRIMARY } from './gist-ui-style';
import { ActionError } from './GistDialogs';

export interface NoteConflictsPageProps {
  readonly onNavigate: (route: string) => void;
}

type Choice = 'keep-current' | 'use-copy';

function useConflicts() {
  const [list, setList] = useState<readonly NoteConflictView[] | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const load = async () => {
    setError(null);
    const answer = await sendMessage('gist/conflicts', {});
    // UI review M4: a failed read is no empty list ("all good"): it stays unread, with a retry.
    setList(answer.success ? answer.data.conflicts : null);
    setError(answer.success ? null : answer.error);
  };
  const loader = useRef(load);
  useEffect(() => {
    void loader.current();
  }, []);
  const resolve = async (
    id: string,
    choice: { readonly kind: Choice } | { readonly kind: 'use-text'; readonly body: string },
  ) => {
    // One resolution at a time, however fast the second press (UI review M4).
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    const answer = await sendMessage('gist/resolveConflict', { id, choice });
    if (answer.success) {
      setLeft(answer.data.remaining);
      await load();
    } else {
      setError(answer.error);
    }
    inFlight.current = false;
    setPending(false);
  };
  return { list, error, left, pending, resolve, reload: load };
}

function Version(props: { readonly label: string; readonly text: string | null }): ReactElement {
  const { t } = useT();
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="font-bold">
        {props.label}
      </span>
      <p
        dir="auto"
        className={`min-h-32 border-2 border-frame p-3 whitespace-pre-wrap ${props.text === null ? 'text-ink2' : ''}`}
      >
        {props.text ?? t('gistUi.notes.noCurrent')}
      </p>
    </div>
  );
}

function MergeForm(props: {
  readonly initial: string;
  readonly onSave: (body: string) => void;
  readonly pending: boolean;
}): ReactElement {
  const { t } = useT();
  const [body, setBody] = useState(props.initial);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    field.current?.focus();
  }, []);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-bold">
        {t('gistUi.notes.mergeLabel')}
      </label>
      <textarea
        id={id}
        ref={field}
        dir="auto"
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
        }}
        className="min-h-40 border-2 border-frame bg-bg p-3 text-ink"
      />
      <div>
        <button
          type="button"
          disabled={props.pending}
          onClick={() => {
            props.onSave(body);
          }}
          className={PRIMARY}
        >
          {t('gistUi.notes.save')}
        </button>
      </div>
    </div>
  );
}

function Choices(props: {
  readonly merging: boolean;
  readonly onChoose: (kind: Choice) => void;
  readonly onMerge: () => void;
  readonly pending: boolean;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-3">
      {(['keep-current', 'use-copy'] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          disabled={props.pending}
          onClick={() => {
            props.onChoose(kind);
          }}
          className={kind === 'keep-current' ? PRIMARY : BUTTON}
        >
          {t(kind === 'keep-current' ? 'gistUi.notes.keep' : 'gistUi.notes.take')}
        </button>
      ))}
      <button
        type="button"
        aria-expanded={props.merging}
        onClick={props.onMerge}
        disabled={props.pending}
        className={BUTTON}
      >
        {t('gistUi.notes.merge')}
      </button>
    </div>
  );
}

/** The card's heading, which takes the focus for each copy (after a resolution, the next one). */
function CardHead(props: {
  readonly id: string;
  readonly name: string;
  readonly position: string;
}): ReactElement {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [props.id]);
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <h2 id={props.id} ref={heading} tabIndex={-1} dir="auto" className="text-[22px] font-bold">
        {props.name}
      </h2>
      <span className="font-mono text-ink2">{props.position}</span>
    </div>
  );
}

function ConflictCard(props: {
  readonly conflict: NoteConflictView;
  readonly index: number;
  readonly total: number;
  readonly onResolve: ReturnType<typeof useConflicts>['resolve'];
  readonly pending: boolean;
}): ReactElement {
  const { t } = useT();
  const { conflict } = props;
  const [merging, setMerging] = useState(false);
  const titleId = useId();
  const name = conflict.fullName ?? t('gistUi.notes.repo', { id: String(conflict.repoId) });
  const both = [conflict.currentBody, conflict.body].flatMap((text) => text ?? []).join('\n\n');
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <CardHead
        id={titleId}
        name={name}
        position={t('gistUi.notes.position', { index: props.index + 1, total: props.total })}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Version label={t('gistUi.notes.current')} text={conflict.currentBody} />
        <Version label={t('gistUi.notes.other')} text={conflict.body} />
      </div>
      <Choices
        merging={merging}
        pending={props.pending}
        onChoose={(kind) => {
          void props.onResolve(conflict.id, { kind });
        }}
        onMerge={() => {
          setMerging(!merging);
        }}
      />
      {merging ? (
        <MergeForm
          initial={both}
          pending={props.pending}
          onSave={(body) => {
            void props.onResolve(conflict.id, { kind: 'use-text', body });
          }}
        />
      ) : null}
    </section>
  );
}

/** The list before it comes: loading, or why it failed with "Try again" (UI review M4). */
function Unread(props: {
  readonly error: MessageKey | null;
  readonly onRetry: () => Promise<void>;
}): ReactElement {
  const { t } = useT();
  return props.error === null ? (
    <p>{t('gistUi.loading')}</p>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <ActionError error={props.error} />
      <button
        type="button"
        onClick={() => {
          void props.onRetry();
        }}
        className={BUTTON}
      >
        {t('gistUi.retry')}
      </button>
    </div>
  );
}

function Pager(props: {
  readonly index: number;
  readonly total: number;
  readonly onMove: (index: number) => void;
}): ReactElement {
  const { t } = useT();
  return (
    <nav aria-label={t('gistUi.notes.title')} className="flex gap-3">
      <button
        type="button"
        disabled={props.index === 0}
        onClick={() => {
          props.onMove(props.index - 1);
        }}
        className={BUTTON}
      >
        {t('gistUi.notes.previous')}
      </button>
      <button
        type="button"
        disabled={props.index >= props.total - 1}
        onClick={() => {
          props.onMove(props.index + 1);
        }}
        className={BUTTON}
      >
        {t('gistUi.notes.next')}
      </button>
    </nav>
  );
}

export function NoteConflictsPage({ onNavigate }: NoteConflictsPageProps): ReactElement {
  const { t } = useT();
  const { list, error, left, pending, resolve, reload } = useConflicts();
  const [index, setIndex] = useState(0);
  const total = list?.length ?? 0;
  const at = Math.min(index, Math.max(0, total - 1));
  const conflict = list?.[at];
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-8 px-7 py-10">
      <h1 className="font-display text-[44px] leading-[1.05]">{t('gistUi.notes.title')}</h1>
      <p role="status">{left === null ? null : t('gistUi.notes.resolved', { count: left })}</p>
      {list === null ? null : <ActionError error={error} />}
      {list === null ? (
        <Unread error={error} onRetry={reload} />
      ) : conflict === undefined ? (
        <div className="flex flex-col items-start gap-4 border-2 border-frame p-7">
          <p className="text-[18px]">{t('gistUi.notes.empty')}</p>
          <button
            type="button"
            onClick={() => {
              onNavigate('/settings');
            }}
            className={PRIMARY}
          >
            {t('gistUi.notes.backToSettings')}
          </button>
        </div>
      ) : (
        <>
          <ConflictCard
            key={conflict.id}
            conflict={conflict}
            index={at}
            total={total}
            onResolve={resolve}
            pending={pending}
          />
          <Pager index={at} total={total} onMove={setIndex} />
        </>
      )}
    </main>
  );
}
