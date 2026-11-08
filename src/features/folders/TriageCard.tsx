// T4.08 (Triage.dc.html): the current repository of the triage queue as one large index card:
// where it comes from and its place in the queue, its name (focused when it comes up, so the next
// repository is announced and the keys work again), its description and facts, why it is in the
// queue, then the tag field and the folder tree. One tag or one folder takes it out of the queue.
import { useEffect, useId, useRef, type ReactElement, type RefObject } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { SourceIcons, StarCount, dateLine, ownerPrefix } from '@/features/dashboard-ui/repo-parts';
import type { RepoView } from '@/features/search/repo-view';
import { TagPicker } from '@/features/tags/TagPicker';
import { useT } from '@/shared/i18n/use-t';
import { InboxIcon } from '@/shared/ui/icons';
import { useFolderInfo } from './folder-context';
import { FolderTreePicker, NoFolders } from './FolderTreePicker';

export interface TriageCardProps {
  readonly repo: RepoView;
  readonly position: number;
  readonly length: number;
  readonly now: number;
  /** Where `t` finds the tag field and `f` the folder tree. */
  readonly tagArea: RefObject<HTMLDivElement | null>;
  readonly folderArea: RefObject<HTMLDivElement | null>;
  readonly onFile: (folderId: string) => void;
}

// The section numbers of the card (Triage.dc.html), shown in Space Mono.
const STEP_NUMBERS = ['01', '02'] as const;
const STEP_TITLE = 'flex items-baseline gap-2.5 font-display text-[19px] font-normal';

function CardTop({ repo, position, length, now }: TriageCardProps): ReactElement {
  const { t, locale } = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-6 py-3">
      <span className="inline-flex min-h-7 items-center gap-1.5 border-[1.5px] border-frame px-2.5 text-[13px] font-bold">
        <SourceIcons repo={repo} className="size-3.5" />
        <span>{dateLine(repo, now, t, locale) ?? ''}</span>
      </span>
      <span className="ms-auto text-[13px] text-ink2">
        {t('triage.position', { position, count: length })}
      </span>
    </div>
  );
}

function Title({ repo, id }: { readonly repo: RepoView; readonly id: string }): ReactElement {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h2 id={id} ref={ref} tabIndex={-1} className="font-normal">
      <bdi dir="ltr" className="block break-all rtl:text-end">
        <span className="block font-mono text-sm text-ink2">{ownerPrefix(repo)}</span>
        <span className="block font-display text-[clamp(30px,4vw,42px)] leading-[1.08]">
          {repo.name}
        </span>
      </bdi>
    </h2>
  );
}

function Facts({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink2">
      <bdi>{repo.language ?? t('common.none')}</bdi>
      <StarCount count={repo.stargazersCount} />
    </div>
  );
}

function Steps(props: TriageCardProps): ReactElement {
  const { t } = useT();
  const { stores, vocabulary } = useLibraryServices();
  const { tree } = useFolderInfo();
  const { repo, tagArea, folderArea, onFile } = props;
  return (
    <>
      <section className="flex flex-col gap-3">
        <h3 className={STEP_TITLE}>
          <span className="font-mono text-[12.5px] text-ink3">{STEP_NUMBERS[0]}</span>
          <span>{t('triage.tagTitle')}</span>
        </h3>
        <div ref={tagArea}>
          <TagPicker
            {...{ vocabulary, repoId: repo.id, current: repo.tags }}
            tagStore={stores.tags}
            repoTagStore={stores.repoTags}
          />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className={STEP_TITLE}>
          <span className="font-mono text-[12.5px] text-ink3">{STEP_NUMBERS[1]}</span>
          <span>{t('triage.folderTitle')}</span>
        </h3>
        <div ref={folderArea}>
          {tree.roots.length === 0 ? (
            <NoFolders />
          ) : (
            <FolderTreePicker
              label={t('folders.picker.label', { name: repo.fullName })}
              checked={repo.folderIds}
              onToggle={(folderId, checked) => {
                if (checked) {
                  onFile(folderId);
                }
              }}
            />
          )}
        </div>
      </section>
    </>
  );
}

export function TriageCard(props: TriageCardProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const { repo } = props;
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col border-[1.5px] border-frame bg-card shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
    >
      <CardTop {...props} />
      <div className="flex flex-col gap-6 px-6 pt-6 pb-7">
        <div className="flex flex-col gap-2.5">
          <Title repo={repo} id={titleId} />
          <p dir="auto" className="text-base leading-normal text-ink2">
            {repo.description ?? t('card.noDescription')}
          </p>
          <Facts repo={repo} />
        </div>
        <p className="flex items-start gap-3 border-[1.5px] border-frame px-3.5 py-3 text-sm">
          <InboxIcon className="mt-px size-[18px]" />
          <span>{t('triage.note')}</span>
        </p>
        <Steps {...props} />
      </div>
    </article>
  );
}
