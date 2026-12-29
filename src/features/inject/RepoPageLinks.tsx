// The links of the repository in its panel (T7.16, FR-17, PRD 3.10). Security review M1: the page
// never holds a link's URL, only its id, host and title; a link opens through `links/open`, from
// the background, in a new tab with no opener and no referrer. Adding (`links/add`) and editing a
// title (`links/update`) run from trusted events only; the background validates every URL with
// the one link schema. Review M3: removing a link happens in the dashboard, which a button opens.
// Code review M4: the rename focuses its field, Escape closes it like Cancel, and the focus goes
// back to the link's rename button when it closes. Security review LOW-2: the rename opens from a
// trusted click only, since its field takes the focus.
import { useState, type ReactElement, type SyntheticEvent } from 'react';
import { linkKind } from '@/features/links/link-kind';
import { linkKindLabel } from '@/features/links/LinkKindIcon';
import { useFocusReturn } from '@/shared/hooks/use-focus-return';
import { useT } from '@/shared/i18n/use-t';
import type { LinkView } from '@/shared/messaging/protocol-library';
import { EditIcon, LinkIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { useInjectServices, useTrusted } from './inject-services';
import { closeOnEscape, stayOnPage } from './panel-forms';
import { linkLabel } from './link-open';
import { LinkAdder } from './RepoPageLinkAdder';
import { useRequestStatus } from './RepoPageSaved';

export interface RepoPageLinksProps {
  readonly fullName: string;
  readonly links: readonly LinkView[];
  readonly onLinks: (links: readonly LinkView[]) => void;
}

interface LinkRowProps {
  readonly fullName: string;
  readonly link: LinkView;
  readonly onLink: (link: LinkView) => void;
}

function TitleForm(props: LinkRowProps & { readonly onDone: () => void }): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const { status, setError } = useRequestStatus();
  const [title, setTitle] = useState(props.link.title);
  const submit = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      const { fullName, link } = props;
      const answer = await send('links/update', { fullName, id: link.id, title });
      setError(answer.success ? null : answer.error);
      if (answer.success) {
        props.onLink(answer.data.link);
        props.onDone();
      }
    }
  };
  return (
    <form className="ro-form ro-grow" onSubmit={stayOnPage} onKeyDown={closeOnEscape(props.onDone)}>
      <input
        className="ro-field"
        dir="auto"
        autoFocus
        aria-label={t('inject.links.renameField')}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
      />
      <div className="ro-line">
        <button type="submit" className="ro-btn" onClick={(event) => void submit(event)}>
          {t('inject.links.renameSave')}
        </button>
        <button type="button" className="ro-btn" data-variant="plain" onClick={props.onDone}>
          {t('inject.links.cancel')}
        </button>
        {status}
      </div>
    </form>
  );
}

function LinkLabel({ link }: { readonly link: LinkView }): ReactElement {
  const { t } = useT();
  return (
    <span className="ro-link-text">
      <bdi dir="auto" className="ro-link-title">
        {linkLabel(link)}
      </bdi>
      <span className="ro-muted ro-link-site">
        {t(linkKindLabel(linkKind(`https://${link.host}`)))}
        <span className="ro-sep" aria-hidden="true" />
        <bdi dir="ltr">{link.host}</bdi>
      </span>
    </span>
  );
}

/**
 * Opens the link from the background, from a trusted click only (security review M1): the open
 * details may be taller than the window, so no visibility gate (the closed panel's is in
 * link-open.ts).
 */
function useTrustedLinkOpen({ fullName, link }: LinkRowProps) {
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const { status, setError } = useRequestStatus();
  const open = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      const answer = await send('links/open', { fullName, id: link.id });
      setError(answer.success ? null : answer.error);
    }
  };
  return { status, open };
}

function LinkRow(props: LinkRowProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const { status, open } = useTrustedLinkOpen(props);
  const [editing, setEditing] = useState(false);
  const [rename, focusRenameLater] = useFocusReturn<HTMLButtonElement>();
  const title = linkLabel(props.link);
  const done = () => {
    focusRenameLater();
    setEditing(false);
  };
  return (
    <li className="ro-link-item">
      {editing ? (
        <TitleForm {...props} onDone={done} />
      ) : (
        <>
          <button
            type="button"
            className="ro-btn ro-grow"
            data-variant="plain"
            aria-label={t('inject.links.open', { title })}
            onClick={(event) => void open(event)}
          >
            <LinkLabel link={props.link} />
          </button>
          <button
            ref={rename}
            type="button"
            className="ro-btn"
            data-variant="icon"
            aria-label={t('inject.links.rename', { title })}
            onClick={(event) => {
              setEditing(trusted(event));
            }}
          >
            <EditIcon className="ro-icon" />
          </button>
          {status}
        </>
      )}
    </li>
  );
}

function LinkList({ fullName, links, onLinks }: RepoPageLinksProps): ReactElement {
  const replace = (next: LinkView) => {
    onLinks(links.map((each) => (each.id === next.id ? next : each)));
  };
  return (
    <ul className="ro-list">
      {links.map((link) => (
        <LinkRow key={link.id} fullName={fullName} link={link} onLink={replace} />
      ))}
    </ul>
  );
}

export function RepoPageLinks({ fullName, links, onLinks }: RepoPageLinksProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const removeInDashboard = (event: SyntheticEvent) => {
    if (trusted(event)) {
      void send('dashboard/open', { route: repoRoute(fullName) });
    }
  };
  return (
    <div className="ro-section">
      <h3 className="ro-section-title">
        <LinkIcon className="ro-icon" />
        {t('inject.links.title')}
      </h3>
      {links.length === 0 ? (
        <p className="ro-muted">{t('inject.links.none')}</p>
      ) : (
        <LinkList fullName={fullName} links={links} onLinks={onLinks} />
      )}
      <div className="ro-line">
        <LinkAdder
          fullName={fullName}
          onAdded={(link) => {
            onLinks([...links, link]);
          }}
        />
        {links.length === 0 ? null : (
          <button type="button" className="ro-btn" data-variant="link" onClick={removeInDashboard}>
            {t('inject.links.remove')}
          </button>
        )}
      </div>
    </div>
  );
}
