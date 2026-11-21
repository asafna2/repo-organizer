// The note of the repository in its panel (T7.08, PRD 3.10). What a person types saves about a
// second after the typing stops (note-autosave.ts), at once on the trusted click of Save, and on
// leaving the panel or the page. Never when the field loses focus: security review M-1, a page
// that calls focus() elsewhere makes the browser fire a trusted blur, so a blur is not a person.
// It saves only a changed note, once. The draft is kept per repository (note-drafts.ts) until its
// text is saved, and "Saved" goes away as soon as the person types.
// Security review M3: an empty note is never sent (the background refuses it); clearing a note
// happens in the dashboard, which this panel opens instead.
import { useEffect, useId, useState, type ReactElement, type SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import type { AnnotationDetail } from '@/shared/messaging/protocol-inject';
import { repoRoute } from './content-routes';
import { useInjectServices, useTrusted } from './inject-services';
import { createNoteAutosave, type NoteAutosave } from './note-autosave';

export interface RepoPageNoteProps {
  readonly fullName: string;
  readonly note: string | null;
  readonly onDetail: (detail: AnnotationDetail) => void;
}

type NoteStatus = 'idle' | 'saved' | 'clear' | MessageKey;

function statusText(status: NoteStatus, t: Translate): string | null {
  if (status === 'idle') {
    return null;
  }
  if (status === 'saved') {
    return t('inject.note.saved');
  }
  return t(status === 'clear' ? 'errors.inject.useDashboard' : status);
}

/** The newest callback, for a save that lands after the render that started it. */
function latestHolder<T>(first: T) {
  let held = first;
  return {
    get: (): T => held,
    set: (next: T): void => {
      held = next;
    },
  };
}

/** Writes a pending change when the panel goes or the browser really leaves the page. */
function useFlushOnLeave(autosave: NoteAutosave): void {
  const { trust } = useInjectServices();
  useEffect(() => {
    const onPageHide = (event: Event): void => {
      if (trust(event)) {
        autosave.flush();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      autosave.flush();
    };
  }, [autosave, trust]);
}

interface SaveShown {
  readonly setSent: (body: string) => void;
  readonly setStatus: (status: NoteStatus) => void;
}

/** The autosave of this note: it lives as long as the field and flushes when it goes. */
function useNoteAutosave(props: RepoPageNoteProps, shown: SaveShown): NoteAutosave {
  const { send, drafts, notePacer } = useInjectServices();
  const [onDetail] = useState(() => latestHolder(props.onDetail));
  useEffect(() => {
    onDetail.set(props.onDetail);
  }, [onDetail, props.onDetail]);
  const [autosave] = useState(() =>
    createNoteAutosave<AnnotationDetail>({
      saved: props.note ?? '',
      pacer: notePacer,
      write: async (note) => {
        const answer = await send('annotations/update', { fullName: props.fullName, note });
        return answer.success
          ? { success: true, data: answer.data.annotation }
          : { success: false, error: answer.error };
      },
      onSaved: (detail, body, current) => {
        shown.setSent(body);
        if (drafts.get(props.fullName) === body) {
          drafts.forget(props.fullName);
        }
        onDetail.get()(detail);
        if (current) {
          shown.setStatus('saved');
        }
      },
      onFailed: shown.setStatus,
    }),
  );
  useFlushOnLeave(autosave);
  return autosave;
}

function useNoteSave(props: RepoPageNoteProps, draft: string) {
  const { drafts } = useInjectServices();
  const trusted = useTrusted();
  const [status, setStatus] = useState<NoteStatus>('idle');
  const [sent, setSent] = useState(props.note ?? '');
  const autosave = useNoteAutosave(props, { setSent, setStatus });
  const save = (event: SyntheticEvent) => {
    if (!trusted(event) || draft === sent) {
      return;
    }
    if (draft.trim() === '') {
      setStatus('clear');
      return;
    }
    autosave.saveNow(draft);
  };
  const typed = (next: string, event: SyntheticEvent) => {
    setStatus('idle');
    if (next === sent) {
      drafts.forget(props.fullName);
    } else {
      drafts.set(props.fullName, next);
    }
    autosave.typed(next, trusted(event));
  };
  return { status, save, typed, dirty: draft !== sent };
}

export function RepoPageNote(props: RepoPageNoteProps): ReactElement {
  const { t } = useT();
  const { send, drafts } = useInjectServices();
  const trusted = useTrusted();
  const id = useId();
  const [draft, setDraft] = useState(() => drafts.get(props.fullName) ?? props.note ?? '');
  const { status, save, typed, dirty } = useNoteSave(props, draft);
  const draftDir = useTextDirection(draft);
  const openDashboard = (event: SyntheticEvent) => {
    if (trusted(event)) {
      void send('dashboard/open', { route: repoRoute(props.fullName) });
    }
  };
  return (
    <div className="ro-section">
      <label className="ro-section-title" htmlFor={id}>
        {t('inject.note.title')}
      </label>
      <textarea
        id={id}
        className="ro-field"
        dir={draftDir}
        aria-label={t('inject.note.field')}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          typed(event.target.value, event);
        }}
      />
      <div className="ro-line">
        <button type="button" className="ro-btn" disabled={!dirty} onClick={save}>
          {t('inject.note.save')}
        </button>
        <span role="status" className={status === 'saved' ? 'ro-muted' : 'ro-error'}>
          {statusText(status, t)}
        </span>
        {status === 'clear' ? (
          <button type="button" className="ro-btn" data-variant="link" onClick={openDashboard}>
            {t('inject.panel.edit')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
