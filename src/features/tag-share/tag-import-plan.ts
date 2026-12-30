// D66: what "Import a tag" will do with each repository of a tag file, shown before anything is
// written. A repository GitHub did not find stays out. One not in the library is saved in the
// extension (`fresh`); every one gets the tag. The file's note goes in when there is none, and
// under the person's own note, after an empty line, when there is one (their note stays); a note
// that already holds the file's text, or that would pass the length limit, stays as it is. A link
// goes in unless the repository already has that address, and while it has fewer than the most
// links a repository holds. The import reads the library again when it writes (tag-import-apply),
// so a change made meanwhile is kept.
import { normalizeLinkUrl } from '@/features/links/link-schema';
import { NOTE_MAX_LENGTH } from '@/features/notes/note-store';
import { MAX_LINKS_PER_OWNER } from '@/features/links/link-store';
import { libraryRow } from '@/features/saved/save-by-name';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { GitHubRepoFields } from '@/shared/db/types';
import type { RepoChecks } from './github-check';
import type { TagFile, TagFileLink } from './tag-file-schema';

export type ImportStores = Pick<
  UserStores,
  'db' | 'tags' | 'repoTags' | 'notes' | 'links' | 'saved'
>;

/** What happens to the note: nothing, the file's note, it under the person's, or it stays out. */
export type NoteStep = 'none' | 'add' | 'under' | 'same' | 'too-long';

export interface NotePlan {
  readonly step: NoteStep;
  /** The body to write, for 'add' and 'under'. */
  readonly body: string | null;
}

export interface LinkPlan {
  readonly add: readonly TagFileLink[];
  /** Links the repository already has, or that pass the most it holds. */
  readonly skipped: number;
}

export interface ImportItem {
  /** As GitHub gave it now: a renamed repository has its new name. */
  readonly repo: GitHubRepoFields;
  /** Not in the library: the import saves it in the extension. */
  readonly fresh: boolean;
  /** The file's note and links of the repository. */
  readonly note: string | null;
  readonly links: readonly TagFileLink[];
  readonly notePlan: NotePlan;
  readonly linkPlan: LinkPlan;
}

export interface TagImportPlan {
  readonly items: readonly ImportItem[];
  /** The file's names GitHub did not find. */
  readonly missing: readonly string[];
}

/** Between the person's note and the one from the file. */
export const NOTE_JOIN = '\n\n';

export function planNote(existing: string | null, incoming: string | null): NotePlan {
  if (incoming === null || incoming.trim() === '') {
    return { step: 'none', body: null };
  }
  if (existing === null || existing.trim() === '') {
    return { step: 'add', body: incoming };
  }
  if (existing.includes(incoming.trim())) {
    return { step: 'same', body: null };
  }
  const joined = `${existing}${NOTE_JOIN}${incoming}`;
  return joined.length > NOTE_MAX_LENGTH
    ? { step: 'too-long', body: null }
    : { step: 'under', body: joined };
}

/** The links to add to a repository that has links at the addresses `existing` (normalized). */
export function planLinks(existing: readonly string[], incoming: readonly TagFileLink[]): LinkPlan {
  const room = Math.max(0, MAX_LINKS_PER_OWNER - existing.length);
  const kept = incoming.reduce<readonly (readonly [string, TagFileLink])[]>((taken, link) => {
    const url = normalizeLinkUrl(link.url);
    const known = (address: string) =>
      existing.includes(address) || taken.some(([seen]) => seen === address);
    if (!url.success || known(url.data) || taken.length >= room) {
      return taken;
    }
    return [...taken, [url.data, link] as const];
  }, []);
  const add = kept.map(([, link]) => link);
  return { add, skipped: incoming.length - add.length };
}

async function itemOf(
  stores: ImportStores,
  repo: GitHubRepoFields,
  entry: TagFile['repos'][number],
): Promise<ImportItem> {
  const inLibrary = (await libraryRow(stores.db, { repoId: repo.id })) !== null;
  const note = entry.note ?? null;
  const links = entry.links ?? [];
  const existingNote = await stores.notes.get(repo.id);
  const existingLinks = await stores.links.listByOwner({ repoId: repo.id });
  return {
    repo,
    fresh: !inLibrary,
    note,
    links,
    notePlan: planNote(existingNote?.body ?? null, note),
    linkPlan: planLinks(
      existingLinks.map((link) => link.url),
      links,
    ),
  };
}

/** What the import of `file` will do, with GitHub's answers on its names in `checks`. */
export async function planTagImport(
  stores: ImportStores,
  file: TagFile,
  checks: RepoChecks,
): Promise<TagImportPlan> {
  let items: readonly ImportItem[] = [];
  let missing: readonly string[] = [];
  for (const entry of file.repos) {
    const check = checks.get(entry.name.toLowerCase());
    if (check?.kind !== 'found') {
      missing = [...missing, entry.name];
    } else if (!items.some((item) => item.repo.id === check.repo.id)) {
      items = [...items, await itemOf(stores, check.repo, entry)];
    }
  }
  return { items, missing };
}
