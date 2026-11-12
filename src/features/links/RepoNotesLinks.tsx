// The user's feedback (2026-11-12): the note and the links of a repository of the library,
// read-only in the popup ("Notes and links", beside "Edit", which still opens them in the
// dashboard). The note is the live body the popup's index already holds (RepoView.note); it keeps
// its line breaks and takes the direction of its letters, as the note editor does
// (text-direction.ts). The links are read live per repository, as the details pane reads them
// (use-live-links.ts), and only while this part is open. A link shows its title and its address;
// only an http or https address opens, in a new tab without an opener, and any other stays text
// (openableLinkUrl).
import { useId, type ReactElement, type ReactNode } from 'react';
import type { Link } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { openableLinkUrl } from './link-schema';
import type { LinkStore } from './link-store';
import { useLiveLinks } from './use-live-links';

export interface RepoNotesLinksProps {
  readonly repoId: number;
  /** The live body of its note, or null. */
  readonly note: string | null;
  readonly store: LinkStore;
}

const HEADING = 'text-[12.5px] font-extrabold tracking-[0.08em] text-ink2';
const EMPTY = 'text-sm text-ink2';

function Part(props: { readonly title: string; readonly children: ReactNode }): ReactElement {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-1.5">
      <h3 id={heading} className={HEADING}>
        {props.title}
      </h3>
      {props.children}
    </section>
  );
}

function NoteView({ note }: { readonly note: string | null }): ReactElement {
  const { t } = useT();
  const dir = useTextDirection(note ?? '');
  return (
    <Part title={t('details.note')}>
      {note === null ? (
        <p className={EMPTY}>{t('popup.repo.noNote')}</p>
      ) : (
        <p dir={dir} className="text-sm leading-[1.6] whitespace-pre-wrap [overflow-wrap:anywhere]">
          {note}
        </p>
      )}
    </Part>
  );
}

/** A link's title and address; the address on one line, cut at its end, whole in its title. */
function LinkText({ link }: { readonly link: Link }): ReactElement {
  return (
    <>
      <span dir="auto" className="text-[14px] font-medium [overflow-wrap:anywhere]">
        {link.title}
      </span>
      <bdi dir="ltr" title={link.url} className="truncate text-[12.5px] text-ink2 rtl:text-end">
        {link.url}
      </bdi>
    </>
  );
}

function LinkRow({ link }: { readonly link: Link }): ReactElement {
  const { t } = useT();
  const href = openableLinkUrl(link.url);
  return (
    <li className="border-b border-line last:border-b-0">
      {href === null ? (
        <span className="flex flex-col gap-0.5 px-3 py-2">
          <LinkText link={link} />
        </span>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 flex-col justify-center gap-0.5 px-3 py-2 text-ink"
        >
          <LinkText link={link} />
          <span className="sr-only">{t('common.newTab')}</span>
        </a>
      )}
    </li>
  );
}

/** Code review P-L5: while the links are read, a polite line says so (none on a failed read). */
function ReadingLinks({ failed }: { readonly failed: boolean }): ReactElement | null {
  const { t } = useT();
  return failed ? null : (
    <p role="status" className={EMPTY}>
      {t('popup.repo.readingLinks')}
    </p>
  );
}

function LinksView(props: { readonly repoId: number; readonly store: LinkStore }): ReactElement {
  const { t } = useT();
  const { links, failed } = useLiveLinks(props.store, { repoId: props.repoId });
  return (
    <Part title={t('details.links')}>
      {links === null ? (
        <ReadingLinks failed={failed} />
      ) : links.length === 0 ? (
        <p className={EMPTY}>{t('popup.repo.noLinks')}</p>
      ) : (
        <ul className="flex flex-col border-[1.5px] border-frame">
          {links.map((link) => (
            <LinkRow key={link.id} link={link} />
          ))}
        </ul>
      )}
      {failed ? (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {t('errors.links.read')}
        </p>
      ) : null}
    </Part>
  );
}

export function RepoNotesLinks(props: RepoNotesLinksProps): ReactElement {
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <NoteView note={props.note} />
      <LinksView repoId={props.repoId} store={props.store} />
    </div>
  );
}
