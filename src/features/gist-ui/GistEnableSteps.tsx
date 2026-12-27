// T8.09, SettingsB.dc.html (off): turning sync on in three steps: what it does, the token's
// permission, and the confirmation. "Turn on and check now" stays disabled until the user ticks
// "a secret gist is not private" (the enable carries that acknowledgement, protocol-gist.ts). The
// heading of each step takes the focus when the step changes, so a screen reader hears where it
// is; a failed check is an alert inside the step. Without a token, the token step offers only to
// connect one (the flow of the account section), and the confirmation cannot be reached.
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useAuthStatus, type AuthStatus } from '@/features/auth/use-auth-status';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, LockIcon, SyncIcon, WarningIcon } from '@/shared/ui/icons';
import { BUTTON, PRIMARY } from './gist-ui-style';

export type EnableStep = 0 | 1 | 2;

export interface GistEnableStepsProps {
  readonly initialStep?: EnableStep;
  /** The heading of the first step shown takes the focus (the steps opened on a press). */
  readonly focusOnStart?: boolean;
  readonly busy: boolean;
  readonly error: MessageKey | null;
  readonly onEnable: () => void;
  readonly onNavigate: (route: string) => void;
}

const STEP_NAMES: readonly MessageKey[] = [
  'gistUi.step.what',
  'gistUi.step.token',
  'gistUi.step.confirm',
];

function StepList({ step }: { readonly step: EnableStep }): ReactElement {
  const { t } = useT();
  return (
    <ol aria-label={t('gistUi.steps.label')} className="grid grid-cols-3 gap-3">
      {STEP_NAMES.map((name, index) => {
        const current = index === step;
        return (
          <li
            key={name}
            aria-current={current ? 'step' : undefined}
            className={`flex min-h-11 items-center gap-2 border-2 border-frame px-3 py-2 ${
              current ? 'bg-inv text-inv shadow-[var(--ro-shadow-x)_4px_0_#afcbff]' : 'bg-soft'
            }`}
          >
            <span className="font-mono font-bold">{index + 1}</span>
            <span>{t(name)}</span>
            {index < step ? (
              <>
                <CheckIcon className="size-4" />
                <span className="sr-only">{t('gistUi.step.done')}</span>
              </>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The three facts before turning sync on, with the sticker color of each (SettingsB). */
const FACTS: readonly (readonly [string, typeof WarningIcon, MessageKey, MessageKey])[] = [
  ['bg-sticker-butter', WarningIcon, 'gistUi.warn.secret.title', 'gistUi.warn.secret.body'],
  ['bg-sticker-leaf', LockIcon, 'gistUi.warn.out.title', 'gistUi.warn.out.body'],
  ['bg-sticker-sky', SyncIcon, 'gistUi.warn.when.title', 'gistUi.warn.when.body'],
];

function Facts(): ReactElement {
  const { t } = useT();
  return (
    <div className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-3.5">
      {FACTS.map(([tone, Icon, heading, text]) => (
        <Fragment key={heading}>
          <span
            className={`flex size-11 items-center justify-center border-2 border-sticker-ink text-sticker-ink ${tone}`}
          >
            <Icon className="size-[22px]" />
          </span>
          <div className="flex flex-col gap-1.5">
            <strong className="text-[17px]">{t(heading)}</strong>
            <span className="leading-relaxed">{t(text)}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

function ConfirmStep(props: GistEnableStepsProps & { readonly onBack: () => void }): ReactElement {
  const { t } = useT();
  const [acknowledged, setAcknowledged] = useState(false);
  return (
    <>
      <Facts />
      <label className="flex min-h-11 items-center gap-3 border-t-2 border-line pt-4">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => {
            setAcknowledged(event.target.checked);
          }}
          className="size-[22px] accent-current"
        />
        <span>{t('gistUi.ack')}</span>
      </label>
      {props.error === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {t(props.error)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!acknowledged || props.busy}
          onClick={props.onEnable}
          className={PRIMARY}
        >
          {t(props.busy ? 'gistUi.checking' : 'gistUi.enable')}
        </button>
        <button type="button" onClick={props.onBack} className={BUTTON}>
          {t('gistUi.back')}
        </button>
      </div>
    </>
  );
}

function StepBody({
  step,
  title,
  focusOnStart,
  children,
}: {
  readonly step: EnableStep;
  readonly title: string;
  readonly focusOnStart: boolean;
  readonly children: ReactNode;
}): ReactElement {
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const shown = useRef<EnableStep | null>(null);
  useEffect(() => {
    // The first step is the section's start: only a step change moves the focus, unless the
    // steps open on the user's press (the notice after a restore). The step last shown tells a
    // change from the first step, also when the effect runs twice for one step (StrictMode in a
    // development build ran it again, and the settings opened at their tags lost the focus), and
    // a new language (a new title) is no change.
    const previous = shown.current;
    shown.current = step;
    if ((previous === null || previous === step) && !focusOnStart) {
      return;
    }
    heading.current?.focus();
  }, [step, focusOnStart]);
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-5 border-2 border-frame p-7 shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
    >
      <h3 id={titleId} ref={heading} tabIndex={-1} className="text-[22px] font-bold">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** What the token step offers: go on or replace the token, or connect one when there is none. */
function TokenActions(props: {
  readonly auth: AuthStatus;
  readonly onNext: () => void;
  readonly onNavigate: (route: string) => void;
}): ReactElement | null {
  const { t } = useT();
  if (props.auth === 'loading') {
    return null;
  }
  if (props.auth === 'missing') {
    return (
      <button
        type="button"
        onClick={() => {
          props.onNavigate('/onboarding');
        }}
        className={PRIMARY}
      >
        {t('settings.account.connect')}
      </button>
    );
  }
  return (
    <>
      <button type="button" onClick={props.onNext} className={PRIMARY}>
        {t('gistUi.next')}
      </button>
      <button
        type="button"
        onClick={() => {
          props.onNavigate('/onboarding/token');
        }}
        className={BUTTON}
      >
        {t('gistUi.token.replace')}
      </button>
    </>
  );
}

function TokenStep(props: {
  readonly auth: AuthStatus;
  readonly onNext: () => void;
  readonly onBack: () => void;
  readonly onNavigate: (route: string) => void;
}): ReactElement {
  const { t } = useT();
  return (
    <>
      <p className="leading-relaxed">{t('gistUi.token.body')}</p>
      <div className="flex flex-wrap gap-3">
        <TokenActions auth={props.auth} onNext={props.onNext} onNavigate={props.onNavigate} />
        <button type="button" onClick={props.onBack} className={BUTTON}>
          {t('gistUi.back')}
        </button>
      </div>
    </>
  );
}

function WhatStep({ onNext }: { readonly onNext: () => void }): ReactElement {
  const { t } = useT();
  return (
    <>
      <p className="leading-relaxed">{t('gistUi.what.body')}</p>
      <div>
        <button type="button" onClick={onNext} className={PRIMARY}>
          {t('gistUi.next')}
        </button>
      </div>
    </>
  );
}

const TITLES: readonly MessageKey[] = [
  'gistUi.what.title',
  'gistUi.token.title',
  'gistUi.confirm.title',
];

export function GistEnableSteps(props: GistEnableStepsProps): ReactElement {
  const { t } = useT();
  const auth = useAuthStatus().status;
  const [chosen, setStep] = useState<EnableStep>(props.initialStep ?? 0);
  // Without a token the confirmation is out of reach, also when the steps opened on it.
  const step: EnableStep = auth === 'missing' && chosen === 2 ? 1 : chosen;
  const back = () => {
    setStep(step === 2 ? 1 : 0);
  };
  const next = () => {
    setStep(step === 0 ? 1 : 2);
  };
  return (
    <div className="flex flex-col gap-7">
      <StepList step={step} />
      <StepBody
        step={step}
        title={t(TITLES[step] ?? 'gistUi.what.title')}
        focusOnStart={props.focusOnStart === true}
      >
        {step === 2 ? <ConfirmStep {...props} onBack={back} /> : null}
        {step === 1 ? (
          <TokenStep auth={auth} onNext={next} onBack={back} onNavigate={props.onNavigate} />
        ) : null}
        {step === 0 ? <WhatStep onNext={next} /> : null}
      </StepBody>
    </div>
  );
}
