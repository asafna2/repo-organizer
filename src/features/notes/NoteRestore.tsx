// The note from before edits on github.com, under the note of the details pane (security review
// M3, PRD 3.10). The version store keeps, per repository, the body from before a run of edits made
// on a github.com page; it is read live, so it shows as soon as one is kept. "Restore this version"
// brings it back, and the body it replaces becomes the version (note-versions.ts restore), so the
// same button undoes a restore. The body keeps its own direction. UI review L2: one restore at a
// time (a double click does not restore and swap back), and after a restore the title says the
// version is the text from before it.
import { liveQuery } from 'dexie';
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteVersion } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { useNow } from '@/shared/time/use-now';
import { createNoteVersionStore, type NoteVersionStore } from './note-versions';

export interface NoteRestoreProps {
  readonly repoId: number;
  readonly db: RepoOrganizerDb;
}

type Outcome =
  { readonly kind: 'idle' | 'restored' } | { readonly kind: 'failed'; readonly key: MessageKey };

function useLiveVersion(repoId: number, db: RepoOrganizerDb) {
  const store = useMemo(() => createNoteVersionStore(db), [db]);
  const [version, setVersion] = useState<NoteVersion | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => store.get(repoId)).subscribe({
      next: setVersion,
      error: () => {
        setVersion(null);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [store, repoId]);
  return { store, version };
}

function OutcomeLine({ outcome }: { readonly outcome: Outcome }): ReactElement {
  const { t } = useT();
  if (outcome.kind === 'failed') {
    return (
      <p role="alert" className="text-sm font-bold text-danger">
        {t(outcome.key)}
      </p>
    );
  }
  return (
    <p role="status" className="text-[12.5px] text-ink2">
      {outcome.kind === 'restored' ? t('noteRestore.restored') : ''}
    </p>
  );
}

/**
 * Code review L7: what the last restore did, and the note stamp of the version it left; a version
 * with another stamp (new edits on github.com while the pane is open) starts the title over.
 */
interface RestoreResult {
  readonly outcome: Outcome;
  readonly stamp: string | null;
}

const IDLE: RestoreResult = { outcome: { kind: 'idle' }, stamp: null };

/** One restore at a time (UI review L2), and its result with the stamp it left (L7). */
function useRestore(store: NoteVersionStore, repoId: number) {
  const [result, setResult] = useState<RestoreResult>(IDLE);
  const restoring = useRef(false);
  const restore = (version: NoteVersion): void => {
    if (restoring.current) {
      return;
    }
    restoring.current = true;
    void store.restore(repoId).then((answer) => {
      restoring.current = false;
      setResult(
        answer.success
          ? { outcome: { kind: 'restored' }, stamp: answer.data?.updatedAt ?? null }
          : {
              outcome: { kind: 'failed', key: answer.error.messageKey },
              stamp: version.noteUpdatedAt,
            },
      );
    });
  };
  return { result, restore };
}

export function NoteRestore({ repoId, db }: NoteRestoreProps): ReactElement | null {
  const { t, locale } = useT();
  const heading = useId();
  const now = useNow();
  const { store, version } = useLiveVersion(repoId, db);
  const bodyDir = useTextDirection(version?.body ?? '');
  const { result, restore } = useRestore(store, repoId);
  if (version === null) {
    return result.outcome.kind === 'idle' ? null : <OutcomeLine outcome={result.outcome} />;
  }
  const { outcome } = result.stamp === version.noteUpdatedAt ? result : IDLE;
  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-2 border-[1.5px] border-line p-3"
    >
      <h4 id={heading} className="text-[12.5px] font-extrabold tracking-[0.08em]">
        {t(outcome.kind === 'restored' ? 'noteRestore.titleRestored' : 'noteRestore.title')}
      </h4>
      <span className="text-[12.5px] text-ink2">
        {t('noteRestore.kept', { time: formatRelativeTime(version.savedAt, now, locale) ?? '' })}
      </span>
      <p dir={bodyDir} className="max-h-40 overflow-y-auto text-sm whitespace-pre-wrap text-ink">
        {version.body}
      </p>
      <button
        type="button"
        onClick={() => {
          restore(version);
        }}
        className="inline-flex min-h-11 cursor-pointer items-center self-start border-2 border-frame bg-bg px-4 font-bold text-ink"
      >
        {t('noteRestore.restore')}
      </button>
      <OutcomeLine outcome={outcome} />
    </section>
  );
}
