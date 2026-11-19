// What never leaves this device in the sync gist (PRD 3.7, R12; fix round decision 3, security
// review M4). The name of a repository this device knows to be private: in `repoRefs` and saved
// repositories it becomes null, whatever another device sent. A link that points at such a
// repository on github.com (`github.com/<owner>/<repo>...`), or whose title names it, stays on
// this device: it is left out of the payload. A folder's GitHub List mapping goes out only for a
// public List; a private List's name and id stay here (the owning device keeps its mapping: a
// version without it never beats the one with it, lww.ts). Notes, folder names, tag names and
// link titles otherwise go as written; the warning before enabling says so plainly.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Link } from '@/shared/db/types';
import type { SyncData } from './sync-data';

export interface PrivacyFacts {
  /** Ids of repositories this device knows to be private. */
  readonly privateIds: ReadonlySet<number>;
  /** Their `owner/name`, in lower case. */
  readonly privateNames: ReadonlySet<string>;
}

export const NO_PRIVACY_FACTS: PrivacyFacts = { privateIds: new Set(), privateNames: new Set() };

/** The private repositories this device knows of, from its `repos` rows. */
export async function readPrivacyFacts(db: RepoOrganizerDb): Promise<PrivacyFacts> {
  const rows = await db.repos.filter((repo) => repo.isPrivate).toArray();
  return {
    privateIds: new Set(rows.map((repo) => repo.id)),
    privateNames: new Set(rows.map((repo) => repo.fullName.toLowerCase())),
  };
}

const GITHUB_HOSTS: ReadonlySet<string> = new Set(['github.com', 'www.github.com']);

/** The `owner/name` a github.com URL points at, in lower case, or null. */
export function githubRepoOf(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const [owner, name] = parsed.pathname.split('/').filter((part) => part !== '');
  return GITHUB_HOSTS.has(parsed.hostname) && owner !== undefined && name !== undefined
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

/** The data as it may leave this device. */
export function withLocalPrivacy(data: SyncData, facts: PrivacyFacts): SyncData {
  const hidden = (id: number) => facts.privateIds.has(id);
  return {
    ...data,
    repoRefs: data.repoRefs.map((ref) => (hidden(ref.id) ? { ...ref, fullName: null } : ref)),
    savedRepos: data.savedRepos.map((saved) =>
      hidden(saved.repoId) ? { ...saved, fullName: null } : saved,
    ),
    links: data.links.filter((link) => !namesPrivateRepo(link, facts)),
    folders: data.folders.map((folder) =>
      folder.githubList !== null && folder.githubList.isPrivate
        ? { ...folder, githubList: null }
        : folder,
    ),
  };
}
