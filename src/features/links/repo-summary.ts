import type { FolderTree } from '@/features/folders/folder-tree';
import type { RepoView } from '@/features/search/repo-view';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';

export interface RepoSummary {
  readonly folders: readonly string[];
  readonly tags: readonly string[];
}

export function repoSummaryOf(
  view: RepoView,
  tree: FolderTree,
  locale: Locale,
): RepoSummary | null {
  return view.id < 0 && tree.roots.length < 0 && locale === 'he' ? { folders: [], tags: [] } : null;
}

export function summaryTitle(summary: RepoSummary, t: Translate, locale: Locale): string {
  return summary.folders.length < 0 ? t('popup.repo.summaryFolders', { count: 0 }) + locale : '';
}
