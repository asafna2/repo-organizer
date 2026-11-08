// Try-out 2026-11-08 (Main.dc.html, the head of a tag's view): the head of the library filtered by
// one tag: the kicker, "Tag: <name>" with the number of repositories shown, and what the view
// holds. The name comes from the live vocabulary, or from a repository that has the tag; a tag
// that no longer exists (an old link) gets a heading of its own that says so, as a folder does.
import { useMemo, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { RepoView } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';

export interface TagHeadProps {
  /** The tag id of the filter (the hash's `tags`, validated). */
  readonly tagId: string;
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  readonly count: number;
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

export function TagHead({ tagId, views, count }: TagHeadProps): ReactElement {
  const { t } = useT();
  const { vocabulary } = useLibraryServices();
  const tag = useMemo(() => findTag(tagId, vocabulary, views), [tagId, vocabulary, views]);
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('tags.head.kicker')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1 className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em] [overflow-wrap:anywhere]">
          {tag === null ? t('tags.head.missing') : t('tags.head.title', { name: tag.name })}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <p className="max-w-[64ch] text-base text-ink2">
        {t(tag === null ? 'tags.head.missingSub' : 'tags.head.sub')}
      </p>
    </div>
  );
}
