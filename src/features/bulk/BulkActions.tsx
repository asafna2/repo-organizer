// The actions of the bulk bar (T6.08, FR-10): tag, folder and follow-up open their picker; save
// and unsave go straight to the preview; suggest tags opens the auto-tag review (T6.10); unstar
// asks in its own confirmation (T6.13) and needs the Starring write permission: without it the
// button is disabled and one line says why. Every local action reaches the database only from the
// preview's Apply (no apply without a preview), through applyBulkPlan, which records its undo entry
// in the same transaction; the outcome goes to the status with Undo. An unstar hands its plan to
// the bulk area, which runs it on GitHub.
import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { AutoTagReview } from '@/features/auto-tag/AutoTagReview';
import { afterFollowUpWrite } from '@/features/follow-ups/follow-up-actions';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { applyBulkPlan } from './bulk-apply';
import { useBulkServices, usePlanner } from './bulk-services';
import type { BulkAction, BulkPlan } from './bulk-types';
import { BulkFolderDialog } from './BulkFolderDialog';
import { BulkFollowUpDialog } from './BulkFollowUpDialog';
import { BulkPreviewDialog } from './BulkPreviewDialog';
import { BulkTagDialog } from './BulkTagDialog';
import { UnstarConfirm } from './UnstarConfirm';
import type { BulkOutcome } from './UndoStatus';

export interface BulkActionsProps {
  /** The selected repositories, in the order of the list. */
  readonly targets: readonly RepoView[];
  readonly now: number;
  readonly onOutcome: (outcome: BulkOutcome) => void;
  /** A confirmed unstar plan, to run on GitHub. */
  readonly onUnstar: (plan: BulkPlan) => void;
}

type Picker = 'tag' | 'folder' | 'followUp';

type Step =
  | { readonly kind: 'idle' }
  | { readonly kind: 'pick'; readonly picker: Picker }
  | { readonly kind: 'preview'; readonly plan: BulkPlan }
  | { readonly kind: 'unstar' }
  | { readonly kind: 'autoTag' };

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

/** The repositories whose follow-ups a plan changes (review M3). */
function followUpIdsOf(plan: BulkPlan): readonly number[] {
  return plan.steps.flatMap(({ action, changes }) =>
    action.kind === 'setFollowUp' || action.kind === 'clearFollowUp'
      ? changes.map((change) => change.repoId)
      : [],
  );
}

/**
 * Applies a previewed plan and reports the outcome; keeps the failure for the preview. A change
 * of follow-ups refreshes the reminders and clears their notifications, as one edit does (M3).
 */
function useApply(onDone: (outcome: BulkOutcome) => void) {
  const { t } = useT();
  const { db, deps } = useBulkServices();
  const { reminders } = useFollowUpServices();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apply = (plan: BulkPlan): void => {
    setBusy(true);
    void applyBulkPlan(db, plan, deps).then(async (result) => {
      setBusy(false);
      if (!result.success) {
        setError(t(result.error.messageKey));
        return;
      }
      const { entryId, changed } = result.data;
      const followUps = followUpIdsOf(plan);
      if (entryId !== null && followUps.length > 0) {
        await afterFollowUpWrite(followUps, reminders);
      }
      const label = { action: plan.action, count: changed, name: plan.name, target: null };
      onDone(entryId === null ? { kind: 'nothing' } : { kind: 'applied', entryId, label });
    });
  };
  return { busy, error, apply, reset: () => setError(null) };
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
  return { step, setStep, applier, close, preview };
}

type Steps = ReturnType<typeof useSteps>;

/** Unstar: disabled without the Starring write permission, described by one line. */
function UnstarButton(props: { readonly onClick: () => void }): ReactElement {
  const { t } = useT();
  const { context } = useBulkServices();
  const why = useId();
  const allowed = context.canWriteStars;
  return (
    <>
      <button
        type="button"
        aria-disabled={allowed ? undefined : 'true'}
        aria-describedby={allowed ? undefined : why}
        onClick={allowed ? props.onClick : undefined}
        className="min-h-11 cursor-pointer px-3.5 font-bold text-danger aria-disabled:cursor-default aria-disabled:text-ink3"
      >
        {t('bulk.action.unstar')}
      </button>
      {allowed ? null : (
        <p id={why} className="order-last basis-full text-[13px] text-ink2">
          {t('bulk.unstar.needsPermission')}
        </p>
      )}
    </>
  );
}

function StepDialog(props: BulkActionsProps & { readonly steps: Steps }): ReactElement | null {
  const { targets, now, steps } = props;
  const { step, setStep, applier, close } = steps;
  const toPreview = (plan: BulkPlan): void => {
    setStep({ kind: 'preview', plan });
  };
  switch (step.kind) {
    case 'pick':
      if (step.picker === 'tag') {
        return <BulkTagDialog {...{ targets, onPlanned: toPreview, onClose: close }} />;
      }
      return step.picker === 'folder' ? (
        <BulkFolderDialog {...{ targets, onPlanned: toPreview, onClose: close }} />
      ) : (
        <BulkFollowUpDialog {...{ targets, now, onPlanned: toPreview, onClose: close }} />
      );
    case 'preview':
      return (
        <BulkPreviewDialog
          {...{ plan: step.plan, busy: applier.busy, error: applier.error, onClose: close }}
          onApply={() => {
            applier.apply(step.plan);
          }}
        />
      );
    case 'autoTag':
      return <AutoTagReview {...{ targets, onPlanned: toPreview, onClose: close }} />;
    case 'unstar':
      return (
        <UnstarConfirm
          targets={targets}
          onClose={close}
          onConfirm={(plan) => {
            close();
            props.onUnstar(plan);
          }}
        />
      );
    default:
      return null;
  }
}

export function BulkActions(props: BulkActionsProps): ReactElement {
  const { t } = useT();
  const steps = useSteps(props);
  const { setStep, preview } = steps;
  const pick = (picker: Picker) => () => {
    setStep({ kind: 'pick', picker });
  };
  return (
    <>
      <ActionButton onClick={pick('tag')}>{t('bulk.action.tag')}</ActionButton>
      <ActionButton onClick={pick('folder')}>{t('bulk.action.folder')}</ActionButton>
      <ActionButton onClick={pick('followUp')}>{t('bulk.action.followUp')}</ActionButton>
      <ActionButton onClick={() => preview({ kind: 'save' })}>{t('bulk.action.save')}</ActionButton>
      <ActionButton onClick={() => preview({ kind: 'unsave' })}>
        {t('bulk.action.unsave')}
      </ActionButton>
      <ActionButton onClick={() => setStep({ kind: 'autoTag' })}>
        {t('bulk.action.autoTag')}
      </ActionButton>
      <UnstarButton onClick={() => setStep({ kind: 'unstar' })} />
      <StepDialog {...props} steps={steps} />
    </>
  );
}
