// The steps of a wizard as a list (T2.16): the current step in the active state (the highlight,
// D50) and announced as the current step, the steps before it with a check and "(completed)".
// D62: the onboarding and the restore wizard both show three steps, each with its own names.
import type { ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';

export type StepLabel<T extends string> = readonly [name: T, label: MessageKey];

export interface StepperProps<T extends string> {
  readonly steps: readonly [StepLabel<T>, StepLabel<T>, StepLabel<T>];
  readonly current: T;
  /** The name of the list. */
  readonly labelKey: MessageKey;
}

export function Stepper<T extends string>({
  steps,
  current,
  labelKey,
}: StepperProps<T>): ReactElement {
  const { t } = useT();
  const at = steps.findIndex(([name]) => name === current);
  return (
    <ol aria-label={t(labelKey)} className="grid grid-cols-3 border-b border-line">
      {steps.map(([name, text], index) => (
        <li
          key={name}
          aria-current={index === at ? 'step' : undefined}
          data-state={index === at ? 'active' : undefined}
          data-hl="active"
          className="flex min-h-[54px] min-w-0 items-center gap-2.5 px-[clamp(10px,1.5vw,16px)] py-2 text-[14.5px] leading-[1.35]"
        >
          {index < at ? (
            <CheckIcon />
          ) : (
            <span aria-hidden="true" className="flex-none font-mono text-[13px] font-bold">
              {index + 1}
            </span>
          )}
          <span className={index === at ? 'font-extrabold' : 'font-medium text-ink2'}>
            {t(text)}
          </span>
          {index < at ? <span className="sr-only">{t('onboarding.step.done')}</span> : null}
        </li>
      ))}
    </ol>
  );
}
