// The background's answers to the content script's link messages (T7.16, FR-17, PRD 3.2): the
// panel of a repository page lists, adds, retitles and opens the links of that repository only.
// The repository must be the one of the sender's page and in the library; a link is used only
// when it belongs to that repository, whatever id the page sends. Every URL goes through the link
// store, so the one link schema refuses forbidden schemes and credentials here, in the
// background, even when the injected UI is bypassed. Security review M1: the answers carry each
// link's host and title, never its URL, so share links never enter github.com's renderer;
// `links/open` opens the stored URL in a new tab from the background (no `tabs` permission is
// needed for that, and the new tab has no opener and no referrer from github.com). M3: removing a
// link is not a message; the panel opens the dashboard for it.
import { browser } from 'wxt/browser';
import { findLibraryEntries } from '@/features/inject/annotations';
import { isSenderRepoPage } from '@/features/inject/sender-page';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Link } from '@/shared/db/types';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions, SenderInfo } from '@/shared/messaging/protocol';
import { linkViewSchema, type LinkView } from '@/shared/messaging/protocol-library';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok, type Result } from '@/shared/result';
import { linkHost, normalizeLinkUrl, sentLinkTitle } from './link-schema';
import { createLinkStore, type LinkStore } from './link-store';

export interface LinkHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  /** Opens a URL in a new tab; `browser.tabs.create` by default. */
  readonly openTab?: (url: string) => Promise<void>;
}

/**
 * A link as the panel gets it (security review M1: never its URL). D60, M2: a title that is an
 * address leaves as the host; L1: a host the answer would refuse leaves as '', link by link.
 */
function view(link: Link): LinkView {
  const found = linkHost(link.url);
  const host = linkViewSchema.shape.host.safeParse(found).success ? found : '';
  return { id: link.id, host, title: sentLinkTitle(link.title, host), position: link.position };
}

async function openInNewTab(url: string): Promise<void> {
  await browser.tabs.create({ url });
}

/** The id of the page's repository in the library, or why the request is refused. */
async function pageRepoId(
  db: RepoOrganizerDb,
  sender: SenderInfo,
  fullName: string,
): Promise<Result<number, MessageKey>> {
  if (!isSenderRepoPage(sender, fullName)) {
    return err('errors.inject.otherPage');
  }
  const [entry] = await findLibraryEntries(db, [fullName]);
  return entry === undefined ? err('errors.inject.notInLibrary') : ok(entry.repoId);
}

/** The link `id` of the page's repository, or why it cannot be used. */
async function ownLink(
  db: RepoOrganizerDb,
  links: LinkStore,
  sender: SenderInfo,
  request: { readonly fullName: string; readonly id: string },
): Promise<Result<Link, MessageKey>> {
  const repoId = await pageRepoId(db, sender, request.fullName);
  if (!repoId.success) {
    return repoId;
  }
  const owned = await links.listByOwner({ repoId: repoId.data });
  const link = owned.find((candidate) => candidate.id === request.id);
  return link === undefined ? err('errors.links.notFound') : ok(link);
}

export function createLinkHandlers(
  deps: LinkHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const links = createLinkStore(db, deps.storeDeps ?? {});
  const openTab = deps.openTab ?? openInNewTab;
  return {
    'links/listByOwner': async ({ fullName }, { sender }) => {
      const repoId = await pageRepoId(db, sender, fullName);
      return repoId.success
        ? ok({ links: (await links.listByOwner({ repoId: repoId.data })).map(view) })
        : repoId;
    },
    'links/add': async ({ fullName, url, title }, { sender }) => {
      const repoId = await pageRepoId(db, sender, fullName);
      if (!repoId.success) {
        return repoId;
      }
      const added = await links.add(
        { repoId: repoId.data },
        title === undefined ? { url } : { url, title },
      );
      return added.success ? ok({ link: view(added.data) }) : err(added.error.messageKey);
    },
    'links/update': async (request, { sender }) => {
      const link = await ownLink(db, links, sender, request);
      if (!link.success) {
        return link;
      }
      const updated = await links.updateTitle(link.data.id, request.title);
      return updated.success ? ok({ link: view(updated.data) }) : err(updated.error.messageKey);
    },
    'links/open': async (request, { sender }) => {
      const link = await ownLink(db, links, sender, request);
      if (!link.success) {
        return link;
      }
      // Reads are trusted (PRD 3.4), but a URL is checked once more before a tab opens it.
      const url = normalizeLinkUrl(link.data.url);
      if (!url.success) {
        return err('errors.links.invalid');
      }
      await openTab(url.data);
      return ok({ opened: true });
    },
  };
}
