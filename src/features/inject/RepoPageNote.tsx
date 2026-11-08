// The note of the repository in its panel (T7.08, PRD 3.10). It saves only on the trusted click of
// Save, never on a timer and never when the field loses focus: security review M-1, a page that
// calls focus() elsewhere makes the browser fire a trusted blur, so a blur is not a person. It
// saves only a changed note, once. The draft is kept per repository (note-drafts.ts), so leaving
// the field or closing the panel loses nothing, and "Saved" goes away as soon as the person types.
// Security review M3: an empty note is never sent (the background refuses it); clearing a note
// happens in the dashboard, which this panel opens instead.
import { useId, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import type { AnnotationDetail } from '@/shared/messaging/protocol-inject';
import { repoRoute } from './content-routes';
import { useInjectServices, useTrusted } from './inject-services';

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

function useNoteSave(props: RepoPageNoteProps, draft: string) {
  const { send, drafts } = useInjectServices();
  const trusted = useTrusted();
  const [status, setStatus] = useState<NoteStatus>('idle');
  const [sent, setSent] = useState(props.note ?? '');
  const busy = useRef(false);
  const save = async (event: SyntheticEvent) => {
    if (!trusted(event) || draft === sent || busy.current) {
      return;
    }
    if (draft.trim() === '') {
      setStatus('clear');
      return;
    }
    busy.current = true;
    const answer = await send('annotations/update', { fullName: props.fullName, note: draft });
    busy.current = false;
    if (!answer.success) {
      setStatus(answer.error);
      return;
    }
    setSent(draft);
    drafts.forget(props.fullName);
    props.onDetail(answer.data.annotation);
    setStatus('saved');
  };
  const typed = (next: string) => {
    setStatus('idle');
    if (next === sent) {
      drafts.forget(props.fullName);
    } else {
      drafts.set(props.fullName, next);
    }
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
          typed(event.target.value);
        }}
      />
      <div className="ro-line">
        <button
          type="button"
          className="ro-btn"
          disabled={!dirty}
          onClick={(event) => void save(event)}
        >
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
