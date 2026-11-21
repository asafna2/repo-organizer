// What never leaves this device in the sync gist (PRD 3.7, R12; decision 3 of the fix round,
// security review M4, re-review N1, N8, N14). `withLocalPrivacy` runs inside `buildPayload`, the
// one function that serializes a payload, so every write path (create on enable, push, the
// confirmed run) goes through it.
// - The name of a repository this device knows to be private: in `repoRefs` and saved
//   repositories it becomes null, whatever another device sent.
// - A link that points at such a repository on a GitHub host (github.com, www.github.com,
//   github.dev, codeload.github.com, raw.githubusercontent.com: `/<owner>/<repo>`; api.github.com:
//   `/repos/<owner>/<repo>`), or whose title names it, stays on this device: a marker goes out in
//   its place (third fix round, R3-8 to R3-10: `LinkMarker`, no address, title, owner or name,
//   with the stamp of the version it masks). Another device writes a pulled marker back as it
//   is, in place of its own version of the link, so the gist stays the same and the pushes stop;
//   it never stores the marker (markers are held aside at the read). A marker ends when the device
//   that wrote it leaves the devices map, or stops filtering the link. Every link tombstone goes
//   out with the URL and title replaced by github.com: a deletion needs no address. A marker newer
//   than a tombstone wins over it, so the filtering device and the deleting one agree.
//   Accepted limit: a device that does not know the repository is private sends the link once.
// - A folder's private GitHub List mapping goes out as a marker only (PRIVATE_LIST_MARKER: no
//   name, no id), so other devices still see the folder as mapped and never merge it as a twin;
//   the owning device keeps its real mapping (local-plan.ts).
// Notes, folder names, tag names and link titles otherwise go as written; the warning before
// enabling says so plainly.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FolderGithubList, Link } from '@/shared/db/types';
import { compareSyncMeta } from '@/shared/sync-meta/sync-meta';
import type { LinkMarker } from './gist-schemas';
import type { SyncData } from './sync-data';

export interface PrivacyFacts {
  /** Ids of repositories this device knows to be private. */
  readonly privateIds: ReadonlySet<number>;
  /** Their `owner/name`, in lower case. */
  readonly privateNames: ReadonlySet<string>;
  /** The link markers of the pulled gist, written back as they are (R3-8). */
  readonly pulledMarkers?: readonly LinkMarker[];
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

/** A link record or a marker in its place, as the payload carries links. */
export type PayloadLink = Link | LinkMarker;

function markerOf(link: Link, deviceId: string): LinkMarker {
  return {
    id: link.id,
    privateMarker: true,
    markedBy: deviceId,
    updatedAt: link.updatedAt,
    deletedAt: null,
    deviceId: link.deviceId,
  };
}

/** The pulled markers another device still in the devices map wrote, by link id (R3-10). */
function liveMarkers(facts: PrivacyFacts, deviceId: string, data: SyncData) {
  const kept = (facts.pulledMarkers ?? []).filter(
    (marker) => marker.markedBy !== deviceId && marker.markedBy in data.devices,
  );
  return new Map(kept.map((marker) => [marker.id, marker]));
}

function privateLinks(data: SyncData, facts: PrivacyFacts, deviceId: string) {
  const markers = liveMarkers(facts, deviceId, data);
  const ids: ReadonlySet<string> = new Set(data.links.map((link) => link.id));
  const links = data.links.map((link): PayloadLink => {
    const pulled = markers.get(link.id);
    if (link.deletedAt !== null) {
      // R3-10: no tombstone needs an address; a newer marker still wins over it.
      return pulled !== undefined && compareSyncMeta(pulled, link) > 0
        ? pulled
        : neutralTombstone(link);
    }
    if (namesPrivateRepo(link, facts)) {
      // Two devices that both filter it write one marker (M3-1): a pulled one of this version or a
      // newer one stays; this device writes its own only when its link is newer.
      const same = pulled !== undefined && compareSyncMeta(pulled, link) >= 0;
      return same ? pulled : markerOf(link, deviceId);
    }
    return pulled ?? link;
  });
  return [...links, ...[...markers.values()].filter((marker) => !ids.has(marker.id))];
}

const NEUTRAL_URL = 'https://github.com/';

/** A link tombstone without its address (R3-10). */
export function neutralTombstone(link: Link): Link {
  return { ...link, url: NEUTRAL_URL, title: 'github.com' };
}

/** The data as it may leave this device (`deviceId`: the writer, for its own markers). */
export function withLocalPrivacy(data: SyncData, facts: PrivacyFacts, deviceId: string): SyncData {
  const hidden = (id: number) => facts.privateIds.has(id);
  return {
    ...data,
    repoRefs: data.repoRefs.map((ref) => (hidden(ref.id) ? { ...ref, fullName: null } : ref)),
    savedRepos: data.savedRepos.map((saved) =>
      hidden(saved.repoId) ? { ...saved, fullName: null } : saved,
    ),
    // The markers ride in the links part (gist-schemas.ts), never in a stored record.
    links: privateLinks(data, facts, deviceId) as readonly Link[],
    folders: data.folders.map((folder) =>
      folder.githubList !== null && folder.githubList.isPrivate
        ? { ...folder, githubList: PRIVATE_LIST_MARKER }
        : folder,
    ),
  };
}
