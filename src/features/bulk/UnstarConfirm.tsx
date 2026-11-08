// T6.13 (UI), T6.08, D49: the confirmation of a bulk unstar, on the preview dialog. Its title and
// its button name the number of repositories GitHub will unstar. The user chooses what happens to
// the ones with no other source: kept as saved in the extension (the default, D49) or removed from
// the library (their data stays). The plan's warnings always include the GitHub Lists warning
// (G2) and the new star date after an undo (A9). The time comes from the write bucket every
// GitHub write shares (T7.23, PRD 3.8: one a second, 60 a minute, 450 an hour), on its own clock,
// so a pause or the stars of an import lengthen it; above 450 the run waits for the hourly budget.
import { useEffect, useId, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import {
  EMPTY_THROTTLE_STATE,
  WRITE_BUDGET,
  estimateDoneAt,
} from '@/features/github-api/write-budget';
import { getWriteThrottle } from '@/features/github-api/write-throttle';
import { useT } from '@/shared/i18n/use-t';
import { formatDuration } from '@/shared/time/duration';
import { Dialog } from '@/shared/ui/Dialog';
import { SECONDARY } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import { usePlanner } from './bulk-services';
import type { BulkPlan } from './bulk-types';
import { BulkPreviewDialog } from './BulkPreviewDialog';

export interface UnstarConfirmProps {
  readonly targets: readonly RepoView[];
  readonly onConfirm: (plan: BulkPlan) => void;
  readonly onClose: () => void;
}

/**
 * How long until the last of `count` writes could start in the shared bucket, on its clock; with
 * the same rules on an empty bucket when the stored budget cannot be read. Null until known.
 */
function useBucketWait(count: number): number | null {
  const { github } = useLibraryServices();
  const throttle = github.throttle ?? getWriteThrottle();
  const [wait, setWait] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const settle = (ms: number): void => {
      if (active) {
        setWait(ms);
      }
    };
    throttle.estimateWaitMs(count).then(settle, () => {
      settle(estimateDoneAt(EMPTY_THROTTLE_STATE, 0, count));
    });
    return () => {
      active = false;
    };
  }, [throttle, count]);
  return wait;
}

/** How long the run takes in the shared write bucket, and the hourly budget above 450 (L1). */
function Estimate({ count }: { readonly count: number }): ReactElement {
  const { t, locale } = useT();
  const wait = useBucketWait(count);
  // The last write takes its own second too.
  const duration = wait === null ? null : formatDuration(wait + WRITE_BUDGET.minIntervalMs, locale);
  return (
    <>
      {duration === null ? null : (
        <p className="text-sm text-ink2">{t('bulk.unstar.estimate', { duration })}</p>
      )}
      {count > WRITE_BUDGET.perHour ? (
        <p className="text-sm font-bold">{t('bulk.unstar.hourly')}</p>
      ) : null}
    </>
  );
}

const CHOICE =
  'flex min-h-11 cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2 last:border-b-0 has-checked:bg-inv has-checked:font-bold has-checked:text-inv';

function Choice(props: {
  readonly group: string;
  readonly checked: boolean;
  readonly label: string;
  readonly onChoose: () => void;
}): ReactElement {
  return (
    <label className={CHOICE}>
      <input
        type="radio"
        name={props.group}
        checked={props.checked}
        onChange={props.onChoose}
        className="size-4 flex-none"
      />
      <span>{props.label}</span>
    </label>
  );
}

export function UnstarConfirm({ targets, onConfirm, onClose }: UnstarConfirmProps): ReactElement {
  const { t } = useT();
  const group = useId();
  const [keepSaved, setKeepSaved] = useState(true);
  const planned = usePlanner(targets)({ kind: 'unstar', keepSaved });
  if (!planned.success) {
    return (
      <Dialog title={t('bulk.action.unstar')} onClose={onClose}>
        <p role="alert" className="font-bold text-danger">
          {t(planned.error.messageKey)}
        </p>
        <button type="button" onClick={onClose} className={`${SECONDARY} self-start`}>
          {t('bulk.cancel')}
        </button>
      </Dialog>
    );
  }
  const plan = planned.data;
  const count = plan.changeCount;
  return (
    <BulkPreviewDialog
      plan={plan}
      title={t('bulk.unstar.title', { count })}
      applyLabel={t('bulk.unstar.confirm', { count })}
      onApply={() => {
        onConfirm(plan);
      }}
      onClose={onClose}
    >
      <fieldset className="flex flex-col border-[1.5px] border-frame">
        <legend className="mb-1.5 font-bold">{t('bulk.unstar.choice')}</legend>
        <Choice
          {...{ group, checked: keepSaved, label: t('bulk.unstar.keep') }}
          onChoose={() => {
            setKeepSaved(true);
          }}
        />
        <Choice
          {...{ group, checked: !keepSaved, label: t('bulk.unstar.remove') }}
          onChoose={() => {
            setKeepSaved(false);
          }}
        />
      </fieldset>
      <Estimate count={count} />
    </BulkPreviewDialog>
  );
}
