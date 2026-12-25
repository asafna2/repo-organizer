// The user's feedback (2026-11-12, on the popup of their own repository's page): under "This repo
// is already in your library", one quiet line says where the repository is: its live folders by
// name (in the language of the page, as the panel on github.com lists them), then its tags in the
// order of the details pane. Both come from what the popup already reads: the repository's view
// (search/repo-view.ts) and the folder tree of the same index, so nothing more is read for it.
// The line is cut at its end; its title tooltip says it all, one part per line, with every name
// isolated from the text around it. D63 (code review LOW-2): an own fork's tags from its original
// follow its own, as its view has them (page-entry.ts reads them).
import type { FolderTree } from '@/features/folders/folder-tree';
import type { RepoView } from '@/features/search/repo-view';
import type { Locale } from '@/shared/i18n/locale';
import { isolate, type Translate } from '@/shared/i18n/translate';

export interface RepoSummary {
  /** The names of its live folders, sorted in the page's language. */
  readonly folders: readonly string[];
  /** The names of its live tags, by normalized name. */
  readonly tags: readonly string[];
}

/** "a, b, c" in both languages, with each part apart (formatToParts). */
export const SUMMARY_LIST: Intl.ListFormatOptions = { style: 'short', type: 'unit' };

/** The folders and the tags of `view`, or null when it has neither. */
export function repoSummaryOf(
  view: RepoView,
  tree: FolderTree,
  locale: Locale,
): RepoSummary | null {
  const folders = view.folderIds
    .flatMap((id) => {
      const node = tree.byId.get(id);
      return node === undefined ? [] : [node.folder];
    })
    .toSorted((a, b) => a.name.localeCompare(b.name, locale) || a.id.localeCompare(b.id))
    .map((folder) => folder.name);
  const tags = [...view.tags, ...view.inheritedTags].map((tag) => tag.name);
  return folders.length === 0 && tags.length === 0 ? null : { folders, tags };
}

/** The whole line for its title: "Folders: a, b" and "Tags: c", one per line, names isolated. */
export function summaryTitle(summary: RepoSummary, t: Translate, locale: Locale): string {
  const list = new Intl.ListFormat(locale, SUMMARY_LIST);
  const part = (label: string, names: readonly string[]) =>
    `${label} ${list.format(names.map(isolate))}`;
  const { folders, tags } = summary;
  return [
    ...(folders.length === 0
      ? []
      : [part(t('popup.repo.summaryFolders', { count: folders.length }), folders)]),
    ...(tags.length === 0 ? [] : [part(t('popup.repo.summaryTags', { count: tags.length }), tags)]),
  ].join('\n');
}
