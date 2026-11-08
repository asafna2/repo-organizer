// The preview of a bulk action (T6.08, FR-10: no apply without a preview), in the shared dialog:
// how many repositories change and which (the first ones, then how many more), what each step
// does, the repositories already as asked with the reason, and the plan's warnings
// (`t(BULK_WARNING_KEYS[code], { count })`). A plan that changes nothing offers no apply. The
// unstar confirmation adds its choices as children and its own apply label.
import { useRef, type ReactElement, type ReactNode, type RefObject } from 'react';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { BULK_WARNING_KEYS, type BulkPlan, type BulkWarning, type PlanStep } from './bulk-types';
import { NO_OP_KEYS, noOpGroups, stepText } from './plan-text';

/** The preview lists this many repositories a step changes, then how many more. */
export const PREVIEW_NAMES = 8;

export interface BulkPreviewDialogProps {
  readonly plan: BulkPlan;
  readonly onApply: () => void;
  readonly onClose: () => void;
  /** An apply is running: the apply button waits. */
  readonly busy?: boolean;
  /** Why the last apply failed. */
  readonly error?: string | null;
  /** The apply button's text; "Apply to N repositories" by default. */
  readonly applyLabel?: string;
  /** The dialog title; "Preview" by default (the unstar names its count). */
  readonly title?: string;
  /** False: the apply is not possible now (the unstar without its permission). */
  readonly canApply?: boolean;
  /** Choices of the action, above the warnings (the unstar's). */
  readonly children?: ReactNode;
}

function StepPreview({ step }: { readonly step: PlanStep }): ReactElement {
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  const more = step.changes.length - PREVIEW_NAMES;
  return (
    <section className="flex flex-col gap-1.5 border-t border-line pt-3">
      <h3 dir="auto" className="font-bold">
        {stepText(step.action, { t, locale, timeZone })}
      </h3>
      {step.changes.length === 0 ? null : (
        <ul className="flex flex-col gap-0.5 font-mono text-[13px]">
          {step.changes.slice(0, PREVIEW_NAMES).map((change) => (
            <li key={change.repoId}>
              <bdi dir="ltr">{change.fullName}</bdi>
            </li>
          ))}
          {more > 0 ? (
            <li className="font-sans">{t('bulk.preview.more', { count: more })}</li>
          ) : null}
        </ul>
      )}
      {noOpGroups(step).map(({ reason, count }) => (
        <p key={reason} className="text-sm text-ink2">
          {t(NO_OP_KEYS[reason], { count })}
        </p>
      ))}
    </section>
  );
}

function Warnings({ warnings }: { readonly warnings: readonly BulkWarning[] }) {
  const { t } = useT();
  if (warnings.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-1.5 border-2 border-frame p-3">
      <h3 className="font-bold">{t('bulk.preview.warnings')}</h3>
      <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
        {warnings.map((warning) => (
          <li key={warning.code}>{t(BULK_WARNING_KEYS[warning.code], { count: warning.count })}</li>
        ))}
      </ul>
    </section>
  );
}

function Actions({
  cancelRef,
  ...props
}: BulkPreviewDialogProps & {
  readonly cancelRef: RefObject<HTMLButtonElement | null>;
}): ReactElement {
  const { t } = useT();
  const { plan } = props;
  return (
    <div className="flex flex-wrap gap-2">
      {plan.changeCount === 0 ? null : (
        <button
          type="button"
          onClick={props.onApply}
          disabled={props.busy === true || props.canApply === false}
          className={`${PRIMARY} disabled:cursor-default disabled:opacity-60`}
        >
          {props.applyLabel ?? t('bulk.preview.apply', { count: plan.changeCount })}
        </button>
      )}
      <button type="button" ref={cancelRef} onClick={props.onClose} className={SECONDARY}>
        {t('bulk.cancel')}
      </button>
    </div>
  );
}

export function BulkPreviewDialog(props: BulkPreviewDialogProps): ReactElement {
  const { t } = useT();
  const { plan, error = null } = props;
  // Review L5: the preview opens on Cancel, so a second Enter does not apply it unread.
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      title={props.title ?? t('bulk.preview.title')}
      onClose={props.onClose}
      initialFocus={cancel}
    >
      <p className="font-bold">{t('bulk.preview.changes', { count: plan.changeCount })}</p>
      {plan.noOpCount === 0 ? null : (
        <p className="text-ink2">{t('bulk.preview.noOps', { count: plan.noOpCount })}</p>
      )}
      {plan.steps.map((step, index) => (
        <StepPreview key={index} step={step} />
      ))}
      {props.children}
      <Warnings warnings={plan.warnings} />
      {plan.changeCount === 0 ? <p className="font-bold">{t('bulk.preview.nothing')}</p> : null}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <Actions {...props} cancelRef={cancel} />
    </Dialog>
  );
}
