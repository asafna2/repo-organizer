// T8.09, ConflictsA.dc.html: one conflict copy in its framed card: the repository and when the
// conflict was found, the note now (grey) next to the version from the other device (butter),
// then "Keep the note now", "Take the version from the other device" and "Merge it myself" (an
// editable text, filled with both and capped at the note limit). The repository name takes the
// focus for each copy.
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { useT } from '@/shared/i18n/use-t';
import type { NoteConflictView } from '@/shared/messaging/protocol-gist';
import { BUTTON, PRIMARY } from './gist-ui-style';
import type { ConflictChoice } from './use-note-conflicts';

export interface ConflictCardProps {
  readonly conflict: NoteConflictView;
  readonly now: number;
  readonly pending: boolean;
  readonly onResolve: (id: string, choice: ConflictChoice) => void;
}

function Version(props: {
  readonly label: string;
  readonly text: string | null;
  readonly tone: string;
}): ReactElement {
  const { t } = useT();
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="font-mono text-[13px]">
        {props.label}
      </span>
      <p
        dir="auto"
        className={`min-h-[190px] border-2 p-3.5 text-[15px] leading-[1.7] whitespace-pre-line ${props.tone}`}
      >
        {props.text ?? t('gistUi.notes.noCurrent')}
      </p>
    </div>
  );
}

/** "Found today at 10:42", or "Found on 12 Nov 2026" on another day. */
function useFound(detectedAt: string, now: number): string {
  const { t, locale } = useT();
  const at = new Date(Date.parse(detectedAt));
  const today = new Date(now).toDateString() === at.toDateString();
  return today
    ? t('gistUi.notes.foundToday', {
        time: new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(at),
      })
    : t('gistUi.notes.foundOn', {
        date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(at),
      });
}

function MergeForm(props: {
  readonly initial: string;
  readonly pending: boolean;
  readonly onSave: (body: string) => void;
}): ReactElement {
  const { t } = useT();
  const [body, setBody] = useState(props.initial.slice(0, USER_DATA_LIMITS.noteBody));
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
        maxLength={USER_DATA_LIMITS.noteBody}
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
  readonly pending: boolean;
  readonly merging: boolean;
  readonly onChoose: (kind: 'keep-current' | 'use-copy') => void;
  readonly onMerge: () => void;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        disabled={props.pending}
        onClick={() => {
          props.onChoose('keep-current');
        }}
        className={PRIMARY}
      >
        {t('gistUi.notes.keep')}
      </button>
      <button
        type="button"
        disabled={props.pending}
        onClick={() => {
          props.onChoose('use-copy');
        }}
        className={BUTTON}
      >
        {t('gistUi.notes.take')}
      </button>
      <button
        type="button"
        aria-expanded={props.merging}
        disabled={props.pending}
        onClick={props.onMerge}
        className={BUTTON}
      >
        {t('gistUi.notes.merge')}
      </button>
    </div>
  );
}

function CardHead(props: {
  readonly id: string;
  readonly fullName: string | null;
  readonly repoId: number;
  readonly found: string;
}): ReactElement {
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [props.id]);
  // Re-review N3: only a full name reads left to right; the fallback is in the page language.
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={props.id} ref={heading} tabIndex={-1} className="text-[18px] font-bold">
        {props.fullName === null ? (
          t('gistUi.notes.repo', { id: String(props.repoId) })
        ) : (
          <bdi dir="ltr">{props.fullName}</bdi>
        )}
      </h2>
      <span className="text-[14px] text-ink2">{props.found}</span>
    </div>
  );
}

/** The note now in the theme grey (re-review N6), next to the other version in butter. */
function Versions(props: {
  readonly current: string | null;
  readonly other: string;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Version
        label={t('gistUi.notes.current')}
        text={props.current}
        tone="border-frame bg-soft text-ink"
      />
      <Version
        label={t('gistUi.notes.other')}
        text={props.other}
        tone="border-sticker-ink bg-sticker-butter text-sticker-ink"
      />
    </div>
  );
}

export function ConflictCard({
  conflict,
  now,
  pending,
  onResolve,
}: ConflictCardProps): ReactElement {
  const [merging, setMerging] = useState(false);
  const titleId = useId();
  const found = useFound(conflict.detectedAt, now);
  const both = [conflict.currentBody, conflict.body].flatMap((text) => text ?? []).join('\n\n');
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4.5 border-2 border-frame p-6 shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
    >
      <CardHead id={titleId} fullName={conflict.fullName} repoId={conflict.repoId} found={found} />
      <Versions current={conflict.currentBody} other={conflict.body} />
      <Choices
        pending={pending}
        merging={merging}
        onChoose={(kind) => {
          onResolve(conflict.id, { kind });
        }}
        onMerge={() => {
          setMerging(!merging);
        }}
      />
      {merging ? (
        <MergeForm
          initial={both}
          pending={pending}
          onSave={(body) => {
            onResolve(conflict.id, { kind: 'use-text', body });
          }}
        />
      ) : null}
    </section>
  );
}
