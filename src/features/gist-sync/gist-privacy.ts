// What never leaves this device in the sync gist (PRD 3.7, R12; decision 3 of the fix round,
// security review M4, re-review N1, N8, N14). `withLocalPrivacy` runs inside `buildPayload`, the
// one function that serializes a payload, so every write path (create on enable, push, the
// confirmed run) goes through it.
// - The name of a repository this device knows to be private: in `repoRefs` and saved
//   repositories it becomes null, whatever another device sent.
// - A link that points at such a repository on a GitHub host (github.com, www.github.com,
//   github.dev, codeload.github.com, raw.githubusercontent.com: `/<owner>/<repo>`; api.github.com:
//   `/repos/<owner>/<repo>`), or whose title names it, stays on this device. Its tombstone still
//   goes out, with the URL and title replaced by github.com, so a deletion reaches the devices
//   that got the link before.
// - A folder's private GitHub List mapping goes out as a marker only (PRIVATE_LIST_MARKER: no
//   name, no id), so other devices still see the folder as mapped and never merge it as a twin;
//   the owning device keeps its real mapping (local-plan.ts).
// Notes, folder names, tag names and link titles otherwise go as written; the warning before
// enabling says so plainly.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FolderGithubList, Link } from '@/shared/db/types';
import type { SyncData } from './sync-data';

export interface PrivacyFacts {
  /** Ids of repositories this device knows to be private. */
  readonly privateIds: ReadonlySet<number>;
  /** Their `owner/name`, in lower case. */
  readonly privateNames: ReadonlySet<string>;
}

export const NO_PRIVACY_FACTS: PrivacyFacts = { privateIds: new Set(), privateNames: new Set() };

/** A private List mapping as it leaves this device: mapped, nothing more. */
export const PRIVATE_LIST_MARKER: FolderGithubList = {
  listId: '-',
  name: '-',
  isPrivate: true,
  lastPushedAt: null,
};

export function isListMarker(list: FolderGithubList | null): boolean {
  return list !== null && list.listId === PRIVATE_LIST_MARKER.listId && list.isPrivate;
}

/** The private repositories this device knows of, from its `repos` rows. */
export async function readPrivacyFacts(db: RepoOrganizerDb): Promise<PrivacyFacts> {
  const rows = await db.repos.filter((repo) => repo.isPrivate).toArray();
  return {
    privateIds: new Set(rows.map((repo) => repo.id)),
    privateNames: new Set(rows.map((repo) => repo.fullName.toLowerCase())),
  };
}

/** Hosts whose path starts with `/<owner>/<repo>`. */
const OWNER_REPO_HOSTS: ReadonlySet<string> = new Set([
  'github.com',
  'www.github.com',
  'github.dev',
  'codeload.github.com',
  'raw.githubusercontent.com',
]);

/** The `owner/name` a GitHub URL points at, in lower case, or null. */
export function githubRepoOf(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const parts = parsed.pathname.split('/').filter((part) => part !== '');
  const [owner, name] =
    parsed.hostname === 'api.github.com' && parts[0] === 'repos'
      ? parts.slice(1)
      : OWNER_REPO_HOSTS.has(parsed.hostname)
        ? parts
        : [];
  return owner !== undefined && name !== undefined
    ? `${owner}/${name.replace(/\.git$/u, '')}`.toLowerCase()
    : null;
}

/** Whether a link names a private repository, by its URL or its title. */
export function namesPrivateRepo(link: Link, facts: PrivacyFacts): boolean {
  const target = githubRepoOf(link.url);
  if (target !== null && facts.privateNames.has(target)) {
    return true;
  }
  const title = link.title.toLowerCase();
  return [...facts.privateNames].some((name) => title.includes(name));
}

function privateLinks(links: readonly Link[], facts: PrivacyFacts): readonly Link[] {
  return links.flatMap((link) => {
    if (!namesPrivateRepo(link, facts)) {
      return [link];
    }
    return link.deletedAt === null
      ? []
      : [{ ...link, url: 'https://github.com/', title: 'github.com' }];
  });
}

/** The data as it may leave this device. */
export function withLocalPrivacy(data: SyncData, facts: PrivacyFacts): SyncData {
  const hidden = (id: number) => facts.privateIds.has(id);
  return {
    ...data,
    repoRefs: data.repoRefs.map((ref) => (hidden(ref.id) ? { ...ref, fullName: null } : ref)),
    savedRepos: data.savedRepos.map((saved) =>
      hidden(saved.repoId) ? { ...saved, fullName: null } : saved,
    ),
    links: privateLinks(data.links, facts),
    folders: data.folders.map((folder) =>
      folder.githubList !== null && folder.githubList.isPrivate
        ? { ...folder, githubList: PRIVATE_LIST_MARKER }
        : folder,
    ),
  };
}
