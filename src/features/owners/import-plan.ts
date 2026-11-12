// The plan of an owner-page import (T7.23, FR-19, D45-D47): what the import does for each chosen
// repository, before anything is written, so the preview can show it and the confirmation writes
// exactly it. Each choice must be a repository of the owner's own listing (from the API, never
// from the page). One already in the library (active and starred or owned, or saved) is skipped
// and nothing is written for it; one to star becomes one to save when the token cannot star
// (D45: saving needs no permission and leaves no trace on GitHub). A target is the folder named
// after the owner (D47: created on confirmation, unless a live top-level folder of that name
// exists, which is reused and never deleted by undo), a live folder the user chose, or none.
// Nothing is filed by topics or language: a repository goes only where the user sent it.
import { folderNameKey } from '@/features/folders/folder-name';
import type { Folder, GitHubRepoFields } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';

export type ImportAction = 'star' | 'save';

export type ImportTarget =
  | { readonly kind: 'owner-folder' }
  | { readonly kind: 'folder'; readonly folderId: string }
  | { readonly kind: 'none' };

export interface ImportChoice {
  readonly id: number;
  readonly action: ImportAction;
  readonly target: ImportTarget;
}

export type PlannedFolder =
  { readonly kind: 'owner' } | { readonly kind: 'folder'; readonly id: string };

export interface PlannedItem {
  readonly repo: GitHubRepoFields;
  readonly action: ImportAction;
  /** null: no folder, also for a skipped repository. */
  readonly folder: PlannedFolder | null;
  /** `skipped`: already in the library, nothing is written for it. */
  readonly status: 'pending' | 'skipped';
  /** Chosen to star, saved instead: the token cannot star (D45). */
  readonly downgraded: boolean;
}

export interface OwnerFolderPlan {
  /** The owner's login as GitHub spells it. */
  readonly name: string;
  /** The live top-level folder of that name the import reuses; null: the import creates it. */
  readonly existingId: string | null;
}

export interface ImportCounts {
  readonly star: number;
  readonly save: number;
  readonly skipped: number;
  readonly downgraded: number;
}

export interface ImportPlan {
  readonly ownerLogin: string;
  readonly items: readonly PlannedItem[];
  /** Null when no repository goes to the owner's folder. */
  readonly ownerFolder: OwnerFolderPlan | null;
}

/** What the preview shows: how many get starred, saved and skipped, and the folder they go to. */
export interface ImportPreview {
  readonly counts: ImportCounts;
  readonly createFolders: readonly string[];
  /** The owner's folder when a live top-level one of that name is reused (D47); else null. */
  readonly reuseFolder: string | null;
}

export interface PlanInput {
  readonly ownerLogin: string;
  readonly choices: readonly ImportChoice[];
  /** The owner's listing of the chosen repositories (collectOwnerRepos). */
  readonly listed: ReadonlyMap<number, GitHubRepoFields>;
  /** Repositories already in the library: active and starred or owned, or saved. */
  readonly inLibrary: ReadonlySet<number>;
  /** The live folders. */
  readonly folders: readonly Folder[];
  readonly canWriteStars: boolean;
}

export interface PlanError {
  readonly code: 'not-listed' | 'folder-not-found';
  readonly messageKey: MessageKey;
}

const NOT_LISTED: PlanError = { code: 'not-listed', messageKey: 'errors.ownerImport.notListed' };
const FOLDER_NOT_FOUND: PlanError = {
  code: 'folder-not-found',
  messageKey: 'errors.folders.notFound',
};

function folderOf(target: ImportTarget): PlannedFolder | null {
  if (target.kind === 'owner-folder') {
    return { kind: 'owner' };
  }
  return target.kind === 'folder' ? { kind: 'folder', id: target.folderId } : null;
}

function planItem(input: PlanInput, choice: ImportChoice, repo: GitHubRepoFields): PlannedItem {
  if (input.inLibrary.has(choice.id)) {
    return { repo, action: choice.action, folder: null, status: 'skipped', downgraded: false };
  }
  const downgraded = choice.action === 'star' && !input.canWriteStars;
  const action = downgraded ? 'save' : choice.action;
  return { repo, action, folder: folderOf(choice.target), status: 'pending', downgraded };
}

/**
 * Among live folders, the top-level one named after the owner (D47), compared by the folder name
 * key (case and spaces aside): the import fills it instead of creating one. The picker asks the
 * same (use-owner-folder.ts), so its wording and the plan agree.
 */
export function existingOwnerFolder(folders: readonly Folder[], ownerLogin: string): Folder | null {
  const key = folderNameKey(ownerLogin);
  const found = folders.find(
    (folder) => folder.parentId === null && folderNameKey(folder.name) === key,
  );
  return found ?? null;
}

function ownerFolderOf(input: PlanInput, items: readonly PlannedItem[]): OwnerFolderPlan | null {
  if (!items.some((item) => item.folder?.kind === 'owner')) {
    return null;
  }
  const existing = existingOwnerFolder(input.folders, input.ownerLogin);
  return { name: input.ownerLogin, existingId: existing?.id ?? null };
}

/** The plan of the chosen repositories, or why the import cannot be planned. */
export function planImport(input: PlanInput): Result<ImportPlan, PlanError> {
  const live: ReadonlySet<string> = new Set(input.folders.map((folder) => folder.id));
  let items: readonly PlannedItem[] = [];
  for (const choice of input.choices) {
    const repo = input.listed.get(choice.id);
    if (repo === undefined) {
      return err(NOT_LISTED);
    }
    if (choice.target.kind === 'folder' && !live.has(choice.target.folderId)) {
      return err(FOLDER_NOT_FOUND);
    }
    items = [...items, planItem(input, choice, repo)];
  }
  return ok({ ownerLogin: input.ownerLogin, items, ownerFolder: ownerFolderOf(input, items) });
}

/** The preview of a plan (PRD T7.23): counts, and the owner's folder it creates or reuses. */
export function previewOf(plan: ImportPlan): ImportPreview {
  const pending = plan.items.filter((item) => item.status === 'pending');
  const owner = plan.ownerFolder;
  return {
    counts: {
      star: pending.filter((item) => item.action === 'star').length,
      save: pending.filter((item) => item.action === 'save').length,
      skipped: plan.items.length - pending.length,
      downgraded: pending.filter((item) => item.downgraded).length,
    },
    createFolders: owner !== null && owner.existingId === null ? [owner.name] : [],
    reuseFolder: owner !== null && owner.existingId !== null ? owner.name : null,
  };
}
