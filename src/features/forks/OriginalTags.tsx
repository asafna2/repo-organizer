// D63 (Details.dc.html): in the tags section of an own fork's details, under its own tags in the
// picker, the tags it shows from its original, in a dashed box: dashed stickers with no way to
// remove them here, where they come from, and "Edit in the original", which opens the original's
// details (its tags change there, and with them the fork's). Nothing shows without such tags.
// The original's name stays whole in its sentence (WholeName.tsx).
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { tagTone } from '@/features/tags/TagBadge';
import { RichMessage } from '@/shared/i18n/RichMessage';
import { useT } from '@/shared/i18n/use-t';
import { TagSticker } from '@/shared/ui/TagSticker';
import { WholeName } from '@/shared/ui/WholeName';

export interface OriginalTagsProps {
  readonly repo: RepoView;
  /** Opens a repository's details; without it, the original is not offered. */
  readonly onOpenRepo?: (id: number) => void;
}

/** D63: whether the details draw the box of the original's tags for `repo`. */
export function showsOriginalTags(repo: RepoView): boolean {
  const parent = repo.forkStatus?.parentFullName ?? null;
  return repo.inheritedTags.length > 0 && repo.originalId !== null && parent !== null;
}

export function OriginalTags({ repo, onOpenRepo }: OriginalTagsProps): ReactElement | null {
  const { t } = useT();
  const { originalId } = repo;
  const parent = repo.forkStatus?.parentFullName ?? null;
  if (!showsOriginalTags(repo) || originalId === null || parent === null) {
    return null;
  }
  return (
    <div className="mt-1 flex flex-col gap-2 border-[1.5px] border-dashed border-frame bg-bg px-3.5 py-3">
      <p className="text-sm font-bold">{t('tags.fromOriginal')}</p>
      <ul aria-label={t('tags.fromOriginal.list')} className="flex flex-wrap gap-2">
        {repo.inheritedTags.map((tag) => (
          <li key={tag.id} className="flex min-w-0">
            <TagSticker tone={tagTone(tag)} dashed>
              <bdi className="truncate">{tag.name}</bdi>
            </TagSticker>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink2">
        <RichMessage
          text={t('tags.fromOriginal.body')}
          slots={{ parent: <WholeName name={parent} className="font-mono" /> }}
        />
        {onOpenRepo === undefined ? null : (
          <>
            {' '}
            <button
              type="button"
              className="cursor-pointer font-bold text-ink underline underline-offset-3"
              onClick={() => {
                onOpenRepo(originalId);
              }}
            >
              {t('tags.fromOriginal.edit')}
            </button>
          </>
        )}
      </p>
    </div>
  );
}
