// The steps of the onboarding wizard (T2.16): the stepper, welcome, the token and the first sync.
// Try-out 2026-11-08: once the first sync is done, its step says what came in.
// D62, R8: Continue looks for a backup after connecting, and says so while it looks.
import { useMemo, type ReactElement } from 'react';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { useSyncStatus, type SyncStatusState } from '@/features/corpus/use-sync-status';
import { scopeCounts } from '@/features/dashboard-ui/library-scopes';
import { useLiveRepos } from '@/features/dashboard-ui/use-live-repos';
import type { FoundBackupView } from '@/features/restore/restore-offer';
import { buildRepoViews } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';
import { useNow } from '@/shared/time/use-now';
import { syncDone } from './first-sync';
import { INTRO, PRIMARY, SECONDARY, TITLE } from './onboarding-style';
import { Stepper, type StepperProps } from './Stepper';
import { TokenForm } from './TokenForm';
import { TokenInstructions } from './TokenInstructions';
import { useConnect } from './use-connect';
import { useTokenCheck } from './use-token-check';

export type Step = 'welcome' | 'token' | 'sync';

const STEPS: StepperProps<Step>['steps'] = [
  ['welcome', 'onboarding.step.welcome'],
  ['token', 'onboarding.step.token'],
  ['sync', 'onboarding.step.sync'],
];

const noClient = () => Promise.resolve(null);

/** The steps, with the current one in the active state (the highlight, D50). */
export function OnboardingStepper({ step }: { readonly step: Step }): ReactElement {
  return <Stepper steps={STEPS} current={step} labelKey="onboarding.steps" />;
}

export function WelcomeStep({ onStart }: { readonly onStart: () => void }): ReactElement {
  const { t } = useT();
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('onboarding.welcome.title')}
        </h1>
        <p className={INTRO}>{t('onboarding.welcome.body')}</p>
      </div>
      <div className="flex justify-end border-t border-line pt-6">
        <button type="button" onClick={onStart} className={PRIMARY}>
          {t('onboarding.start')}
        </button>
      </div>
    </>
  );
}

export interface TokenStepProps {
  readonly onBack: () => void;
  readonly onConnected: () => void;
  /** D62, R8: looks for a backup after connecting; one this device can restore comes here. */
  readonly onBackupFound?: ((backup: FoundBackupView) => void) | undefined;
}

export function TokenStep({ onBack, onConnected, onBackupFound }: TokenStepProps): ReactElement {
  const { t } = useT();
  const check = useTokenCheck();
  const connect = useConnect(check, onConnected, onBackupFound);
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('onboarding.token.title')}
        </h1>
        <p className={INTRO}>{t('onboarding.token.intro', { host: 'api.github.com' })}</p>
      </div>
      <TokenInstructions />
      <TokenForm check={check} />
      {connect.saveError === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {t(connect.saveError)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-6">
        <button type="button" onClick={onBack} className={SECONDARY}>
          {t('onboarding.back')}
        </button>
        <button
          type="button"
          disabled={check.state.kind !== 'verified' || connect.searching}
          onClick={connect.start}
          className={PRIMARY}
        >
          <span>{t(connect.searching ? 'restore.offer.searching' : 'onboarding.continue')}</span>
          <ArrowIcon className="size-[18px] ltr:-scale-x-100" />
        </button>
      </div>
    </>
  );
}

export interface SyncStepProps {
  readonly onDone: () => void;
  /** The sync state, when the caller follows it; the step follows it itself by default. */
  readonly sync?: SyncStatusState;
}

/**
 * Try-out 2026-11-08: what the first sync brought in, from the sidebar's counts (repositories
 * still on GitHub). Mounted only once a sync is done, so it never reads the table while a sync
 * writes page after page.
 */
function SyncResult(): ReactElement | null {
  const { t } = useT();
  const { repos } = useLiveRepos();
  const counts = useMemo(
    () => (repos === null ? null : scopeCounts(buildRepoViews(repos))),
    [repos],
  );
  if (counts === null) {
    return null;
  }
  const stars = t('onboarding.sync.stars', { count: counts.starred });
  return (
    <p className="text-base font-bold">
      {t('onboarding.sync.result', { stars, count: counts.mine })}
    </p>
  );
}

export function SyncStep({ onDone, sync }: SyncStepProps): ReactElement {
  const { t } = useT();
  const now = useNow();
  const own = useSyncStatus(sync === undefined);
  const state = sync ?? own;
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('onboarding.sync.title')}
        </h1>
        <p className={INTRO}>{t('onboarding.sync.body')}</p>
      </div>
      <div className="flex flex-col gap-2">
        <SyncStatus now={now} getClient={noClient} sync={state} />
        {syncDone(state) ? <SyncResult /> : null}
      </div>
      <div className="flex justify-end border-t border-line pt-6">
        <button type="button" onClick={onDone} className={PRIMARY}>
          {t('onboarding.sync.open')}
        </button>
      </div>
    </>
  );
}
