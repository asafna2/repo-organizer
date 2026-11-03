// The plan of an owner-page import (T7.23, FR-19). Stub: specified by import-plan.test.ts.
import type { Folder, GitHubRepoFields } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { err, type Result } from '@/shared/result';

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
  readonly folder: PlannedFolder | null;
  readonly status: 'pending' | 'skipped';
  readonly downgraded: boolean;
}

export interface OwnerFolderPlan {
  readonly name: string;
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
  readonly ownerFolder: OwnerFolderPlan | null;
}

export interface ImportPreview {
  readonly counts: ImportCounts;
  readonly createFolders: readonly string[];
}

export interface PlanInput {
  readonly ownerLogin: string;
  readonly choices: readonly ImportChoice[];
  readonly listed: ReadonlyMap<number, GitHubRepoFields>;
  readonly inLibrary: ReadonlySet<number>;
  readonly folders: readonly Folder[];
  readonly canWriteStars: boolean;
}

export interface PlanError {
  readonly code: 'not-listed' | 'folder-not-found';
  readonly messageKey: MessageKey;
}

export const planImport: (input: PlanInput) => Result<ImportPlan, PlanError> = () =>
  err({ code: 'not-listed', messageKey: 'errors.ownerImport.notListed' });

export const previewOf: (plan: ImportPlan) => ImportPreview = () => ({
  counts: { star: 0, save: 0, skipped: 0, downgraded: 0 },
  createFolders: [],
});
