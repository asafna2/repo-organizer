// D59 (try-out 2026-11-12, the user's choice): the folders and tags of a repository in the
// library, shown at once in the head of its page's panel, and whether it has a note (never the
// note: it waits for "Show details", D56). One component behind one switch, so they can go back
// behind the click: with SHOW_SUMMARY_INLINE false the details show this same summary instead of
// the head. The row is cut, never wrapped (the head keeps its fixed height): at most
// INLINE_ITEMS_MAX folders and tags, folders first, then "+N", which names the rest.
import type { ReactElement } from 'react';
import { tagTone } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import type { FolderChip, LibraryState, TagChip } from '@/shared/messaging/protocol-inject';
import { FolderIcon } from '@/shared/ui/icons';
import { NoteIcon } from './inject-icons';

/**
 * Whether the folders and tags show in the head at once; false shows them in the details. Typed
 * `boolean`, not `true`, so both of its uses stay real branches.
 */
export const SHOW_SUMMARY_INLINE: boolean = true;
/** At most this many folders and tags show; the rest count in "+N". */
export const INLINE_ITEMS_MAX = 4;

type Item =
  | { readonly kind: 'folder'; readonly folder: FolderChip }
  | { readonly kind: 'tag'; readonly tag: TagChip };

function itemsOf(state: LibraryState): readonly Item[] {
  return [
    ...state.folders.map((folder): Item => ({ kind: 'folder', folder })),
    ...state.tags.map((tag): Item => ({ kind: 'tag', tag })),
  ];
}

function keyOf(item: Item): string {
  return item.kind === 'folder' ? `folder:${item.folder.id}` : `tag:${item.tag.id}`;
}

function nameOf(item: Item): string {
  return item.kind === 'folder' ? item.folder.name : item.tag.name;
}

function ItemView({ item }: { readonly item: Item }): ReactElement {
  const { t } = useT();
  if (item.kind === 'tag') {
    return (
      <span className="ro-tag" data-tone={tagTone(item.tag)}>
        <bdi>{item.tag.name}</bdi>
      </span>
    );
  }
  return (
    <span className="ro-chip ro-folder">
      <FolderIcon className="ro-icon" />
      <span className="ro-sr">{t('inject.summary.folder')} </span>
      <bdi>{item.folder.name}</bdi>
    </span>
  );
}

/** "+N" for the folders and tags the row has no room for; its name lists them. */
function More({ names }: { readonly names: readonly string[] }): ReactElement {
  const { t } = useT();
  const list = names.join(', ');
  return (
    <span
      className="ro-more"
      role="img"
      title={list}
      aria-label={t('inject.summary.moreLabel', { count: names.length, names: list })}
    >
      {t('inject.summary.more', { count: names.length })}
    </span>
  );
}

export function RepoHeadSummary({ state }: { readonly state: LibraryState }): ReactElement {
  const { t } = useT();
  const items = itemsOf(state);
  const rest = items.slice(INLINE_ITEMS_MAX);
  return (
    <span className="ro-summary" role="group" aria-label={t('inject.summary.label')}>
      {items.slice(0, INLINE_ITEMS_MAX).map((item) => (
        <ItemView key={keyOf(item)} item={item} />
      ))}
      {rest.length === 0 ? null : <More names={rest.map(nameOf)} />}
      {state.hasNote ? (
        <span className="ro-chip">
          <NoteIcon />
          {t('inject.summary.hasNote')}
        </span>
      ) : null}
    </span>
  );
}
