// The steps of the onboarding wizard (T2.16): the stepper, welcome, the token and the first sync.
// Try-out 2026-11-08: once the first sync is done, its step says what came in.
import { useMemo, useState, type ReactElement } from 'react';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { useSyncStatus, type SyncStatusState } from '@/features/corpus/use-sync-status';
import { scopeCounts } from '@/features/dashboard-ui/library-scopes';
import { useLiveRepos } from '@/features/dashboard-ui/use-live-repos';
import { buildRepoViews } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';
import { ArrowIcon, CheckIcon } from '@/shared/ui/icons';
import { useNow } from '@/shared/time/use-now';
import { TokenForm } from './TokenForm';
import { TokenInstructions } from './TokenInstructions';
import { useTokenCheck } from './use-token-check';

export type Step = 'welcome' | 'token' | 'sync';

const STEPS: readonly (readonly [Step, MessageKey])[] = [
  ['welcome', 'onboarding.step.welcome'],
  ['token', 'onboarding.step.token'],
  ['sync', 'onboarding.step.sync'],
];

const PRIMARY =
  'inline-flex min-h-12 cursor-pointer items-center gap-2.5 border-2 border-inv bg-inv px-5.5 font-bold text-inv disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY = 'min-h-12 cursor-pointer border-2 border-frame bg-bg px-5 font-bold text-ink';
const TITLE = 'font-display text-[clamp(36px,5vw,48px)] leading-[1.05] tracking-[-0.01em]';
const INTRO = 'max-w-[60ch] text-base leading-[1.6] text-ink2';
const noClient = () => Promise.resolve(null);

/** The steps, with the current one in the active state (the highlight, D50). */
export function Stepper({ step }: { readonly step: Step }): ReactElement {
  const { t } = useT();
  const current = STEPS.findIndex(([name]) => name === step);
  return (
    <ol aria-label={t('onboarding.steps')} className="grid grid-cols-3 border-b border-line">
      {STEPS.map(([name, label], index) => (
        <li
          key={name}
          aria-current={index === current ? 'step' : undefined}
          data-state={index === current ? 'active' : undefined}
          data-hl="active"
          className="flex min-h-[54px] min-w-0 items-center gap-2.5 px-[clamp(10px,1.5vw,16px)] py-2 text-[14.5px] leading-[1.35]"
        >
          {index < current ? (
            <CheckIcon />
          ) : (
            <span aria-hidden="true" className="flex-none font-mono text-[13px] font-bold">
              {index + 1}
            </span>
          )}
          <span className={index === current ? 'font-extrabold' : 'font-medium text-ink2'}>
            {t(label)}
          </span>
          {index < current ? <span className="sr-only">{t('onboarding.step.done')}</span> : null}
        </li>
      ))}
    </ol>
  );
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
}

export function TokenStep({ onBack, onConnected }: TokenStepProps): ReactElement {
  const { t } = useT();
  const check = useTokenCheck();
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const onContinue = async (): Promise<void> => {
    const connected = await check.connect();
    if (!connected.success) {
      setSaveError(connected.error);
      return;
    }
    void sendMessage('sync/start', { mode: 'full' });
    onConnected();
  };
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
      {saveError === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {t(saveError)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-6">
        <button type="button" onClick={onBack} className={SECONDARY}>
          {t('onboarding.back')}
        </button>
        <button
          type="button"
          disabled={check.state.kind !== 'verified'}
          onClick={() => {
            void onContinue();
          }}
          className={PRIMARY}
        >
          <span>{t('onboarding.continue')}</span>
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

function syncDone({ progress, status }: SyncStatusState): boolean {
  const running = progress?.phase === 'running' || status?.running === true;
  const succeeded = [status?.starred, status?.owned].some((source) => source?.lastSuccessAt);
  return !running && succeeded;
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
