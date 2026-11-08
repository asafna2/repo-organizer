// T6.13 (UI), T6.08, D49: the confirmation of a bulk unstar, on the preview dialog. Its title and
// its button name the number of repositories GitHub will unstar. The user chooses what happens to
// the ones with no other source: kept as saved in the extension (the default, D49) or removed from
// the library (their data stays). The plan's warnings always include the GitHub Lists warning
// (G2) and the new star date after an undo (A9). At one request a second, the time is about one
// second a repository (a shared write bucket arrives with Phase 7).
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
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
 * PRD 3.8: about 450 star writes an hour (GitHub's secondary limit is about 500). Above it the
 * run may stop at GitHub's hourly limit; the shared write bucket arrives with P7 (review L1).
 */
export const UNSTAR_HOURLY_LIMIT = 450;

/** How long the run takes at one request a second, and GitHub's hourly limit above 450 (L1). */
function Estimate({ count }: { readonly count: number }): ReactElement {
  const { t } = useT();
  return (
    <>
      <p className="text-sm text-ink2">{t('bulk.unstar.estimate', { count })}</p>
      {count > UNSTAR_HOURLY_LIMIT ? (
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
