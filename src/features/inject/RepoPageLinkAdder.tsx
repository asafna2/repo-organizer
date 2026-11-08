// "+ Link" in the panel of a repository page (T7.16, FR-17): the address and an optional title,
// sent with `links/add` from a trusted click on Add (Enter in a field clicks it too) only: a page
// script can submit a form without a person, and the browser then fires a trusted submit event, so
// the submit itself only stays on the page. The background normalizes and validates the address
// with the one link schema (http and https only) and answers with the host and title, never the
// URL, which leaves the page once typed (security review M1). Code review M4: the address takes
// the focus when the form opens, Escape closes it like Cancel, and the focus goes back to "+ Link"
// when it closes, also after the link was added. Security review LOW-2: "+ Link" opens the form
// from a trusted click only, since its address field takes the focus.
import { useState, type KeyboardEvent, type ReactElement, type SyntheticEvent } from 'react';
import { useFocusReturn } from '@/shared/hooks/use-focus-return';
import { useT } from '@/shared/i18n/use-t';
import type { LinkView } from '@/shared/messaging/protocol-library';
import { PlusIcon } from './inject-icons';
import { useInjectServices, useTrusted } from './inject-services';
import { useRequestStatus } from './RepoPageSaved';

interface Draft {
  readonly url: string;
  readonly title: string;
}

export interface LinkAdderProps {
  readonly fullName: string;
  readonly onAdded: (link: LinkView) => void;
}

function useAddLink({ fullName, onAdded }: LinkAdderProps, close: () => void) {
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const { status, setError } = useRequestStatus();
  const submit = async (event: SyntheticEvent, draft: Draft) => {
    if (!trusted(event) || draft.url.trim() === '') {
      return;
    }
    const title = draft.title.trim() === '' ? {} : { title: draft.title };
    const answer = await send('links/add', { fullName, url: draft.url, ...title });
    setError(answer.success ? null : answer.error);
    if (answer.success) {
      onAdded(answer.data.link);
      close();
    }
  };
  return { status, submit };
}

/** A submit only stays on the page; the request goes from the trusted click of the button. */
export function stayOnPage(event: SyntheticEvent): void {
  event.preventDefault();
}

/** Escape closes a form of the panel, like its Cancel button (code review M4). */
export function closeOnEscape(close: () => void): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === 'Escape') {
      close();
    }
  };
}

function LinkForm(props: LinkAdderProps & { readonly onClose: () => void }): ReactElement {
  const { t } = useT();
  const [draft, setDraft] = useState<Draft>({ url: '', title: '' });
  const { status, submit } = useAddLink(props, props.onClose);
  return (
    <form
      className="ro-form ro-grow"
      onSubmit={stayOnPage}
      onKeyDown={closeOnEscape(props.onClose)}
    >
      <input
        className="ro-field"
        dir="ltr"
        inputMode="url"
        required
        autoFocus
        aria-label={t('inject.links.url')}
        value={draft.url}
        onChange={(event) => {
          setDraft({ ...draft, url: event.target.value });
        }}
      />
      <input
        className="ro-field"
        dir="auto"
        aria-label={t('inject.links.titleField')}
        value={draft.title}
        onChange={(event) => {
          setDraft({ ...draft, title: event.target.value });
        }}
      />
      <div className="ro-line">
        <button type="submit" className="ro-btn" onClick={(event) => void submit(event, draft)}>
          {t('inject.links.submit')}
        </button>
        <button type="button" className="ro-btn" data-variant="plain" onClick={props.onClose}>
          {t('inject.links.cancel')}
        </button>
        {status}
      </div>
    </form>
  );
}

export function LinkAdder(props: LinkAdderProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const [open, setOpen] = useState(false);
  const [plus, focusPlusLater] = useFocusReturn<HTMLButtonElement>();
  if (open) {
    return (
      <LinkForm
        {...props}
        onClose={() => {
          focusPlusLater();
          setOpen(false);
        }}
      />
    );
  }
  return (
    <button
      ref={plus}
      type="button"
      className="ro-btn"
      data-variant="dashed"
      aria-label={t('inject.links.addLabel')}
      onClick={(event) => {
        setOpen(trusted(event));
      }}
    >
      <PlusIcon />
      {t('inject.links.add')}
    </button>
  );
}
