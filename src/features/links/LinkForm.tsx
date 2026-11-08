// The form that adds a link (T3.18): a URL, written left to right, and an optional title in its
// own direction. While the URL is typed, the kind found from its hostname shows under the form
// (no request is made). Submitting goes through the store, which checks the URL with the one link
// schema: a forbidden scheme, credentials, a duplicate or the 50-link limit shows an error, linked
// to the URL field, and nothing is saved.
import { useId, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { linkKind } from './link-kind';
import { LinkKindIcon, linkKindLabel } from './LinkKindIcon';
import { linkErrorText } from './link-messages';
import { linkHost, normalizeLinkUrl } from './link-schema';
import type { LinkError, LinkOwner, LinkStore } from './link-store';

/** The owner of the new link, a repository or (Phase 4, T4.13) a folder, and the store. */
export type LinkFormProps = LinkOwner & { readonly store: LinkStore };

const FIELD = 'min-h-[46px] min-w-0 border-2 bg-bg px-3 text-ink';

function Preview({ url }: { readonly url: string }): ReactElement | null {
  const { t } = useT();
  const normalized = normalizeLinkUrl(url);
  if (!normalized.success) {
    return null;
  }
  const kind = linkKind(normalized.data);
  return (
    <p className="flex items-center gap-2 text-[13px] text-ink2">
      <LinkKindIcon kind={kind} size="small" />
      <span>{t('links.detected', { kind: t(linkKindLabel(kind)) })}</span>
      <bdi dir="ltr">{linkHost(normalized.data)}</bdi>
    </p>
  );
}

function useLinkForm(props: LinkFormProps) {
  const { store } = props;
  const owner: LinkOwner =
    'folderId' in props ? { folderId: props.folderId } : { repoId: props.repoId };
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<LinkError | null>(null);
  // Review L6: one add at a time, so a second Enter is not refused as a duplicate of the first.
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (saving.current) {
      return;
    }
    saving.current = true;
    setBusy(true);
    void store
      .add(owner, { url, title })
      .then((result) => {
        setError(result.success ? null : result.error);
        if (result.success) {
          setUrl('');
          setTitle('');
        }
      })
      .finally(() => {
        saving.current = false;
        setBusy(false);
      });
  };
  return { url, setUrl, title, setTitle, error, submit, busy };
}

interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function UrlField(
  props: FieldProps & { readonly invalid: boolean; readonly errorId: string | null },
) {
  const { t } = useT();
  return (
    <>
      <label htmlFor={props.id} className="sr-only">
        {props.label}
      </label>
      <input
        id={props.id}
        type="url"
        dir="ltr"
        value={props.value}
        placeholder={t('links.urlPlaceholder')}
        aria-invalid={props.invalid}
        aria-describedby={props.errorId ?? undefined}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className={`${FIELD} flex-[1_1_100%] text-start ${props.invalid ? 'border-danger' : 'border-frame'}`}
      />
    </>
  );
}

function TitleField(props: FieldProps): ReactElement {
  const { t } = useT();
  return (
    <>
      <label htmlFor={props.id} className="sr-only">
        {props.label}
      </label>
      <input
        id={props.id}
        dir="auto"
        value={props.value}
        placeholder={t('links.titlePlaceholder')}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className={`${FIELD} flex-[1_1_160px] border-frame`}
      />
    </>
  );
}

export function LinkForm(props: LinkFormProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const form = useLinkForm(props);
  const { error } = form;
  const errorId = error === null ? null : `${id}-error`;
  return (
    <form
      noValidate
      aria-label={t('links.form')}
      onSubmit={form.submit}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap gap-2">
        <UrlField
          id={`${id}-url`}
          label={t('links.url')}
          value={form.url}
          onChange={form.setUrl}
          invalid={error !== null && error.code !== 'title-too-long'}
          errorId={errorId}
        />
        <TitleField
          id={`${id}-title`}
          label={t('links.title')}
          value={form.title}
          onChange={form.setTitle}
        />
        <button
          type="submit"
          aria-disabled={form.busy}
          className="min-h-[46px] flex-none cursor-pointer border-2 border-inv bg-inv px-[18px] font-bold text-inv"
        >
          {t('links.add')}
        </button>
      </div>
      <Preview url={form.url} />
      {error === null ? null : (
        <p id={errorId ?? undefined} role="alert" className="text-[13.5px] font-bold text-danger">
          {linkErrorText(error, t)}
        </p>
      )}
    </form>
  );
}
