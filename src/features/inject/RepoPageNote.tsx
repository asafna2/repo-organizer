// The note of the repository in its panel (T7.08, PRD 3.10). It saves only on an explicit Save or
// when the person leaves the field, both trusted events, never on a timer: a timer is not a
// person, and the tab may write at most 20 times a minute. It saves only a changed note, once.
// Security review M3: an empty note is never sent (the background refuses it); clearing a note
// happens in the dashboard, which this panel opens instead.
import { useId, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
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
  const { send } = useInjectServices();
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
    props.onDetail(answer.data.annotation);
    setStatus('saved');
  };
  return { status, save, dirty: draft !== sent };
}

export function RepoPageNote(props: RepoPageNoteProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const id = useId();
  const [draft, setDraft] = useState(props.note ?? '');
  const { status, save, dirty } = useNoteSave(props, draft);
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
        dir="auto"
        aria-label={t('inject.note.field')}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={(event) => void save(event)}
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
