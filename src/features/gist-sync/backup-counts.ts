// D62: what a backup gist holds, as the restore screens count it: the live records of each kind
// the restore brings back. The screens show five of them as tiles (restore-counts.ts); review
// round 2 L5: taggings and follow-ups come back too, so a backup of only those is no empty one.
// Folder memberships and import batches only come with other data, and are not counted.

export interface BackupCounts {
  readonly tags: number;
  readonly notes: number;
  readonly links: number;
  readonly savedRepos: number;
  readonly folders: number;
  readonly repoTags: number;
  readonly followUps: number;
}

const RESTORED_KINDS = [
  'tags',
  'notes',
  'links',
  'savedRepos',
  'folders',
  'repoTags',
  'followUps',
] as const satisfies readonly (keyof BackupCounts)[];

/** Whether the backup holds anything the restore brings back. */
export function holdsAnything(counts: BackupCounts): boolean {
  return RESTORED_KINDS.some((kind) => counts[kind] > 0);
}
