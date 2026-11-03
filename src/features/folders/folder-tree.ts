// The folder tree (FR-18, D41, PRD 3.3 and 3.7): pure functions over folder records.
import type { Folder } from '@/shared/db/types';

/** D41: a top-level folder is level 1, and there are at most 4 levels. */
export const MAX_FOLDER_DEPTH = 4;

export interface FolderNode {
  readonly folder: Folder;
  readonly depth: number;
  readonly ancestorIds: readonly string[];
  readonly children: readonly FolderNode[];
}

export interface FolderTree {
  readonly roots: readonly FolderNode[];
  readonly byId: ReadonlyMap<string, FolderNode>;
}

export type MoveCheck = 'ok' | 'not-found' | 'parent-not-found' | 'into-itself' | 'too-deep';

export type TreeIssueKind = 'missing-parent' | 'cycle' | 'too-deep' | 'duplicate-name';

export interface TreeIssue {
  readonly kind: TreeIssueKind;
  readonly folderId: string;
}

export type TreeRepairRule = 'orphan' | 'cycle' | 'depth' | 'name';

export interface TreeRepair {
  readonly folderId: string;
  readonly rule: TreeRepairRule;
}

export interface TreeRepairResult {
  readonly folders: readonly Folder[];
  readonly changed: readonly Folder[];
  readonly repairs: readonly TreeRepair[];
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const compareFolders: (a: Folder, b: Folder) => number = notImplemented;

export const buildFolderTree: (folders: readonly Folder[]) => FolderTree = notImplemented;

export const flattenTree: (tree: FolderTree) => readonly FolderNode[] = notImplemented;

export const subtreeIds: (node: FolderNode) => readonly string[] = notImplemented;

export const subtreeHeight: (node: FolderNode) => number = notImplemented;

export const folderPath: (tree: FolderTree, id: string) => readonly Folder[] = notImplemented;

export const canAddSubfolder: (tree: FolderTree, parentId: string | null) => boolean =
  notImplemented;

export const checkMove: (tree: FolderTree, id: string, parentId: string | null) => MoveCheck =
  notImplemented;

export const moveTargets: (tree: FolderTree, id: string) => readonly (string | null)[] =
  notImplemented;

export const findTreeIssue: (folders: readonly Folder[]) => TreeIssue | null = notImplemented;

export const repairTree: (folders: readonly Folder[]) => TreeRepairResult = notImplemented;
