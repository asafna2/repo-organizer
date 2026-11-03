// T4.08, FR-07, NFR-09 (Triage.dc.html): the triage queue at `#/unsorted`. One unsorted repository
// at a time, from every source, with the session's progress; the keys of triage-keys.ts work
// anywhere on the page except in a field, where Escape leaves the field so they work again. The
// buttons do the same as the keys. An empty queue says so, and brings skipped repositories back
// on request. Skips are never stored (D19). A failed read of the user data is said instead of
// loading forever (Phase 3 UI review M4). Phase 5 (T5.07): `d` opens the follow-up picker for the
// current repository in a dialog (follow-ups/triage-key.ts), and the queue's keys rest meanwhile.
import { useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { FollowUpDialog } from '@/features/follow-ups/FollowUpDialog';
import { isFollowUpTriageKey } from '@/features/follow-ups/triage-key';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';
import { useFolderInfo } from './folder-context';
import { PRIMARY, SECONDARY } from './folder-ui';
import { TriageCard } from './TriageCard';
import { TRIAGE_KEYS, isEditableTarget, triageAction, type TriageAction } from './triage-keys';
import { TriageButtons, TriageLegend } from './TriageControls';
import { useTriageQueue, type TriageQueue } from './use-triage-queue';

export interface UnsortedQueueProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The user data could not be read, so the queue cannot be built (instead of loading). */
  readonly userDataFailed?: boolean;
  readonly now: number;
  readonly onBack: () => void;
}

/** What the page shows before the queue: loading, or why it cannot be built. */
function QueueWaiting({ failed }: { readonly failed: boolean }): ReactElement {
  const { t } = useT();
  return failed ? (
    <p role="alert" className="border-2 border-frame p-4 font-bold text-danger">
      {t('errors.userData.read')}
    </p>
  ) : (
    <p className="text-ink2">{t('empty.loading')}</p>
  );
}

interface Areas {
  readonly tag: RefObject<HTMLDivElement | null>;
  readonly folder: RefObject<HTMLDivElement | null>;
}

function runAction(action: TriageAction, queue: TriageQueue, areas: Areas, skip: () => void) {
  const { current } = queue;
  const moves: Readonly<Record<TriageAction, () => void>> = {
    tag: () => areas.tag.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus(),
    folder: () =>
      areas.folder.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus(),
    next: queue.next,
    previous: queue.previous,
    skip,
    open: () => {
      if (current !== null) {
        window.open(current.htmlUrl, '_blank', 'noopener,noreferrer');
      }
    },
  };
  moves[action]();
}

/** Phase 5 (T5.07): the follow-up picker of `d`; the queue's keys rest while it is open. */
interface FollowUpKey {
  readonly open: boolean;
  readonly show: (repo: RepoView) => void;
}

/**
 * The queue's keys on the whole page, while the queue has a repository. The listener is set in a
 * layout effect, in the same task as the render it reads: a key right after a new card shows
 * never reaches the listener of the render before (with an empty queue, it did nothing).
 */
function useTriageKeys(
  queue: TriageQueue,
  { tag, folder }: Areas,
  skip: () => void,
  followUp: FollowUpKey,
): void {
  useLayoutEffect(() => {
    const areas: Areas = { tag, folder };
    const onKey = (event: KeyboardEvent): void => {
      const editable = isEditableTarget(event.target);
      if (followUp.open) {
        return;
      }
      if (event.key === 'Escape' && editable && event.target instanceof HTMLElement) {
        event.target.blur();
        return;
      }
      if (!editable && isFollowUpTriageKey(event) && queue.current !== null) {
        event.preventDefault();
        followUp.show(queue.current);
        return;
      }
      const { ctrlKey, metaKey, altKey, key, code } = event;
      const action = triageAction({ key, code, ctrlKey, metaKey, altKey, editable });
      if (action !== null && queue.current !== null) {
        event.preventDefault();
        runAction(action, queue, areas, skip);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  });
}

function Progress({ queue, onBack }: { readonly queue: TriageQueue; readonly onBack: () => void }) {
  const { t } = useT();
  const share = queue.total === 0 ? 0 : Math.round((queue.sorted / queue.total) * 100);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b-[3px] border-frame pb-3.5">
      <button
        type="button"
        onClick={onBack}
        className={`${SECONDARY} inline-flex items-center gap-2`}
      >
        <ArrowIcon className="size-[18px] rtl:rotate-180" />
        <span>{t('triage.back')}</span>
      </button>
      <div className="ms-auto flex min-w-0 items-center gap-3">
        <span className="text-sm text-ink2">
          {t('triage.progress', { done: queue.sorted, total: queue.total })}
        </span>
        <div
          role="progressbar"
          aria-label={t('triage.progressLabel')}
          aria-valuemin={0}
          aria-valuemax={queue.total}
          aria-valuenow={queue.sorted}
          className="h-3.5 w-[220px] min-w-24 shrink border-[1.5px] border-frame bg-soft"
        >
          <div className="h-full bg-inv" style={{ inlineSize: `${String(share)}%` }} />
        </div>
      </div>
    </div>
  );
}

function QueueDone({
  queue,
  onBack,
}: {
  readonly queue: TriageQueue;
  readonly onBack: () => void;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-col items-center gap-4 border-[1.5px] border-frame bg-card px-6 py-14 text-center">
      <h2 className="font-display text-[36px] leading-[1.15] font-normal">
        {t('triage.done.title')}
      </h2>
      <p className="max-w-[460px] text-base text-ink2">{t('triage.done.body')}</p>
      {queue.skipped === 0 ? null : <p>{t('triage.done.skipped', { count: queue.skipped })}</p>}
      <div className="flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onBack} className={PRIMARY}>
          {t('triage.back')}
        </button>
        {queue.skipped === 0 ? null : (
          <button type="button" onClick={queue.startOver} className={SECONDARY}>
            {t('triage.startOver')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Skipping and filing the current repository, each announced. */
function useQueueActions(queue: TriageQueue) {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const { tree } = useFolderInfo();
  const [announcement, setAnnouncement] = useState('');
  const { current } = queue;
  const skip = (): void => {
    if (current !== null) {
      setAnnouncement(t('triage.skipped', { name: current.fullName }));
      queue.skip();
    }
  };
  const file = (folderId: string): void => {
    if (current !== null) {
      const folder = tree.byId.get(folderId)?.folder.name ?? '';
      void stores.folderItems.add(folderId, current.id).then((result) => {
        setAnnouncement(
          result.success ? t('triage.filed', { name: current.fullName, folder }) : '',
        );
      });
    }
  };
  return { announcement, skip, file, say: setAnnouncement };
}

/** Phase 5 (T5.07): the follow-up picker that `d` opens for a repository of the queue. */
function useFollowUpDialog(now: number, say: (text: string) => void) {
  const [repo, setRepo] = useState<RepoView | null>(null);
  const dialog =
    repo === null ? null : (
      <FollowUpDialog
        {...{ repo, now }}
        onSet={say}
        onClose={() => {
          setRepo(null);
        }}
      />
    );
  return { key: { open: repo !== null, show: setRepo }, dialog };
}

export function UnsortedQueue(props: UnsortedQueueProps): ReactElement {
  const { views, now, onBack } = props;
  const { t } = useT();
  const queue = useTriageQueue(views);
  const tagArea = useRef<HTMLDivElement>(null);
  const folderArea = useRef<HTMLDivElement>(null);
  const { announcement, skip, file, say } = useQueueActions(queue);
  const followUp = useFollowUpDialog(now, say);
  const { current } = queue;
  useTriageKeys(queue, { tag: tagArea, folder: folderArea }, skip, followUp.key);
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-[22px] px-5 pt-8 pb-14">
      <Progress queue={queue} onBack={onBack} />
      <h1 className="font-display text-[clamp(36px,5vw,48px)] leading-[1.05]">
        {t('triage.title')}
      </h1>
      {views === null ? (
        <QueueWaiting failed={props.userDataFailed === true} />
      ) : current === null ? (
        <QueueDone queue={queue} onBack={onBack} />
      ) : (
        <>
          <TriageCard
            key={current.id}
            {...{ now, repo: current, position: queue.position, length: queue.length }}
            onFile={file}
            tagArea={tagArea}
            folderArea={folderArea}
          />
          <TriageButtons repo={current} keys={TRIAGE_KEYS} queue={queue} onSkip={skip} />
          <TriageLegend />
        </>
      )}
      {followUp.dialog}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </main>
  );
}
