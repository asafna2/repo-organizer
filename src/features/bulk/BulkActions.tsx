// The actions of the bulk bar (T6.08, FR-10): tag, folder and follow-up open their picker; save
// and unsave go straight to the preview. Every action reaches the database only from the preview's
// Apply (no apply without a preview), through applyBulkPlan, which records its undo entry in the
// same transaction; the outcome goes to the status with "Undo".
import { useState, type ReactElement, type ReactNode } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { applyBulkPlan } from './bulk-apply';
import { useBulkServices, usePlanner } from './bulk-services';
import type { BulkAction, BulkPlan } from './bulk-types';
import { BulkFolderDialog } from './BulkFolderDialog';
import { BulkFollowUpDialog } from './BulkFollowUpDialog';
import { BulkPreviewDialog } from './BulkPreviewDialog';
import { BulkTagDialog } from './BulkTagDialog';
import type { BulkOutcome } from './UndoStatus';

export interface BulkActionsProps {
  /** The selected repositories, in the order of the list. */
  readonly targets: readonly RepoView[];
  readonly now: number;
  readonly onOutcome: (outcome: BulkOutcome) => void;
}

type Picker = 'tag' | 'folder' | 'followUp';

type Step =
  | { readonly kind: 'idle' }
  | { readonly kind: 'pick'; readonly picker: Picker }
  | { readonly kind: 'preview'; readonly plan: BulkPlan };

const IDLE: Step = { kind: 'idle' };

export const ACTION_BUTTON =
  'min-h-11 cursor-pointer px-3.5 font-medium text-ink aria-disabled:cursor-default aria-disabled:text-ink3';

export function ActionButton(props: {
  readonly onClick: () => void;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <button type="button" onClick={props.onClick} className={ACTION_BUTTON}>
      {props.children}
    </button>
  );
}

/** Applies a previewed plan and reports the outcome; keeps the failure for the preview. */
function useApply(onDone: (outcome: BulkOutcome) => void) {
  const { t } = useT();
  const { db, deps } = useBulkServices();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apply = (plan: BulkPlan): void => {
    setBusy(true);
    void applyBulkPlan(db, plan, deps).then((result) => {
      setBusy(false);
      if (!result.success) {
        setError(t(result.error.messageKey));
        return;
      }
      const { entryId, changed } = result.data;
      const label = { action: plan.action, count: changed, name: plan.name, target: null };
      onDone(entryId === null ? { kind: 'nothing' } : { kind: 'applied', entryId, label });
    });
  };
  return { busy, error, apply, reset: () => setError(null) };
}

function PickerDialog(props: {
  readonly picker: Picker;
  readonly targets: readonly RepoView[];
  readonly now: number;
  readonly onPlanned: (plan: BulkPlan) => void;
  readonly onClose: () => void;
}): ReactElement {
  const { picker, now, ...rest } = props;
  if (picker === 'tag') {
    return <BulkTagDialog {...rest} />;
  }
  return picker === 'folder' ? (
    <BulkFolderDialog {...rest} />
  ) : (
    <BulkFollowUpDialog {...rest} now={now} />
  );
}

/** Which dialog is open, and the moves between them. */
function useSteps({ targets, onOutcome }: BulkActionsProps) {
  const { t } = useT();
  const [step, setStep] = useState<Step>(IDLE);
  const plan = usePlanner(targets);
  const applier = useApply((outcome) => {
    setStep(IDLE);
    onOutcome(outcome);
  });
  const close = (): void => {
    applier.reset();
    setStep(IDLE);
  };
  const preview = (action: BulkAction): void => {
    const planned = plan(action);
    if (planned.success) {
      setStep({ kind: 'preview', plan: planned.data });
    } else {
      onOutcome({ kind: 'error', message: t(planned.error.messageKey) });
    }
  };
  const pick = (picker: Picker) => () => {
    setStep({ kind: 'pick', picker });
  };
  return { step, setStep, applier, close, preview, pick };
}

export function BulkActions(props: BulkActionsProps): ReactElement {
  const { targets, now } = props;
  const { t } = useT();
  const { step, setStep, applier, close, preview, pick } = useSteps(props);
  return (
    <>
      <ActionButton onClick={pick('tag')}>{t('bulk.action.tag')}</ActionButton>
      <ActionButton onClick={pick('folder')}>{t('bulk.action.folder')}</ActionButton>
      <ActionButton onClick={pick('followUp')}>{t('bulk.action.followUp')}</ActionButton>
      <ActionButton onClick={() => preview({ kind: 'save' })}>{t('bulk.action.save')}</ActionButton>
      <ActionButton onClick={() => preview({ kind: 'unsave' })}>
        {t('bulk.action.unsave')}
      </ActionButton>
      {step.kind === 'pick' ? (
        <PickerDialog
          {...{ targets, now, picker: step.picker, onClose: close }}
          onPlanned={(planned) => {
            setStep({ kind: 'preview', plan: planned });
          }}
        />
      ) : null}
      {step.kind === 'preview' ? (
        <BulkPreviewDialog
          plan={step.plan}
          busy={applier.busy}
          error={applier.error}
          onApply={() => {
            applier.apply(step.plan);
          }}
          onClose={close}
        />
      ) : null}
    </>
  );
}
