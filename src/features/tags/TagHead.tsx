// Try-out 2026-11-08 (Main.dc.html, the head of a tag's view): the head of the library filtered by
// one tag: the kicker, "Tag: <name>" with the number of repositories shown, and what the view
// holds. The name comes from the live vocabulary, or from a repository that has the tag; a tag
// that no longer exists (an old link) gets a heading of its own that says so, as a folder does.
// Round 29 (S18): under the head's line, "Rename" renames the tag on every repository with it
// (TagRename.tsx); until the library reads a write, the head shows the tag it gave (its new name),
// so a revived record (a name a deleted tag had) never reads as a tag that no longer exists.
// D66: "Export" beside "Rename" writes the file of the tag (tag-share/TagHeadActions.tsx), and the
// line beside them says what an export or an import of the tag did. A tag an import just made is
// shown by its name until the library reads it (the line says what the import did), and a tag the
// import's Undo deleted keeps the line, without the words for a tag deleted by hand.
import { useMemo, useRef, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { RepoView } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { useHeadLine, type HeadLineEntry } from '@/features/tag-share/head-lines';
import { HeadLineOnly, TagHeadActions } from '@/features/tag-share/TagHeadActions';
import { membersOf, useTagRename } from './use-tag-rename';

export interface TagHeadProps {
  /** The tag id of the filter (the hash's `tags`, validated). */
  readonly tagId: string;
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  readonly count: number;
  /** Shows the view of another tag: the one this was merged into, or a revived record. */
  readonly onShowTag?: (id: string) => void;
}

/** The live tag with `id`, from the vocabulary or from a repository that has it. */
export function findTag(
  id: string,
  vocabulary: readonly Tag[],
  views: readonly RepoView[] | null,
): Tag | null {
  const known = vocabulary.find((tag) => tag.id === id);
  if (known !== undefined) {
    return known;
  }
  const holder = views?.find((view) => view.tagIds.includes(id));
  return holder?.tags.find((tag) => tag.id === id) ?? null;
}

/** The repositories the view of the tag `id` shows: those that have it, and are not gone. */
function viewsWith(id: string, views: readonly RepoView[] | null): readonly RepoView[] {
  return (views ?? []).filter((view) => view.status !== 'gone' && view.shownTagIds.includes(id));
}

/** The name the head shows: the tag's, or the one an import just gave a tag not read yet. */
function shownName(tag: Tag | null, entry: HeadLineEntry | null): string | null {
  if (tag !== null) {
    return tag.name;
  }
  const line = entry?.line;
  return line?.kind === 'imported' && typeof line.undo !== 'object' ? line.tagName : null;
}

export function TagHead({ tagId, views, count, onShowTag }: TagHeadProps): ReactElement {
  const { t } = useT();
  const { vocabulary } = useLibraryServices();
  const found = useMemo(() => findTag(tagId, vocabulary, views), [tagId, vocabulary, views]);
  const members = useMemo(() => membersOf(tagId, views), [tagId, views]);
  const memberViews = useMemo(() => viewsWith(tagId, views), [tagId, views]);
  const openerRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const input = { openerRef, headingRef, tagId, found, members, onShowTag };
  const rename = useTagRename(input);
  const { tag } = rename;
  const entry = useHeadLine(tagId);
  const name = shownName(tag, entry);
  const sub = name !== null ? 'tags.head.sub' : entry === null ? 'tags.head.missingSub' : null;
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('tags.head.kicker')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em] [overflow-wrap:anywhere]"
        >
          {name === null ? t('tags.head.missing') : t('tags.head.title', { name })}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      {sub === null ? null : <p className="max-w-[64ch] text-base text-ink2">{t(sub)}</p>}
      {tag === null ? (
        <HeadLineOnly tagId={tagId} />
      ) : (
        <TagHeadActions
          {...{ tag, members, memberViews, rename, openerRef, headingRef }}
          views={views ?? []}
        />
      )}
    </div>
  );
}
