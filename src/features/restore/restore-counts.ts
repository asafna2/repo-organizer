// D62, R6 and R7: the five counts of a backup, in the order the canvas shows them (tags, notes,
// links, saved repositories, folders). Step 2 shows each as a number over its name; step 3 lists
// them in one line, joined by commas only: a Hebrew "ו" before a digit breaks the line badly.
// Review F4: the line leaves out what came back empty, and a backup of nothing is not offered.
// Review round 2 L5: whether a backup holds anything also counts the kinds no tile shows
// (taggings, follow-ups: backup-counts.ts), so the line may name nothing at all.
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import type { BackupCountsView } from './restore-offer';

/** The kinds the screens name, one tile each. */
export type CountKind = 'tags' | 'notes' | 'links' | 'savedRepos' | 'folders';

/** The counts of the kinds the screens name. */
export type TileCounts = Readonly<Pick<BackupCountsView, CountKind>>;

export const COUNT_KINDS: readonly CountKind[] = [
  'tags',
  'notes',
  'links',
  'savedRepos',
  'folders',
];

const NAMES: Readonly<Record<CountKind, MessageKey>> = {
  tags: 'restore.stat.tags',
  notes: 'restore.stat.notes',
  links: 'restore.stat.links',
  savedRepos: 'restore.stat.savedRepos',
  folders: 'restore.stat.folders',
};

const COUNTS: Readonly<Record<CountKind, MessageKey>> = {
  tags: 'restore.count.tags',
  notes: 'restore.count.notes',
  links: 'restore.count.links',
  savedRepos: 'restore.count.savedRepos',
  folders: 'restore.count.folders',
};

/** What a count counts, in the plural form of the count ("תגים" under "24"). */
export function statLabel(kind: CountKind, count: number, t: Translate): string {
  return t(NAMES[kind], { count });
}

/** "24 תגים, 26 הערות, 16 קישורים, 68 ריפוזיטוריז שמורים, תיקייה אחת", without the zeros. */
export function restoredList(counts: TileCounts, t: Translate): string {
  return COUNT_KINDS.filter((kind) => counts[kind] > 0)
    .map((kind) => t(COUNTS[kind], { count: counts[kind] }))
    .join(', ');
}
