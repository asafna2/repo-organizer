// D62, R4 (Main.dc.html): the first step of the restore. It says the extension's data on this
// computer was deleted and, when a Gist sync ever finished here (the marker in storage.local),
// that the backup can bring everything back. The token is renewed, checked, saved with its
// profile, and the full sync starts, as on the onboarding's token step; then the backup step.
import type { ReactElement } from 'react';
import { INTRO, PRIMARY, TITLE } from '@/features/auth/onboarding-style';
import { useConnect } from '@/features/auth/use-connect';
import { useTokenCheck } from '@/features/auth/use-token-check';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';
import { RenewCard } from './RenewCard';
import { KICKER } from './restore-parts';
import { useSyncedOnce } from './use-synced-once';

function LostHeader(): ReactElement {
  const { t } = useT();
  const known = useSyncedOnce();
  return (
    <div className="flex flex-col gap-2.5">
      <p className={KICKER}>{t('restore.lost.kicker')}</p>
      {known === null ? null : (
        <>
          <h1 tabIndex={-1} className={TITLE}>
            {t(known ? 'restore.token.titleKnown' : 'restore.token.title')}
          </h1>
          <p className={INTRO}>{t(known ? 'restore.token.introKnown' : 'restore.token.intro')}</p>
        </>
      )}
    </div>
  );
}

export function RestoreTokenStep({
  onConnected,
}: {
  readonly onConnected: () => void;
}): ReactElement {
  const { t } = useT();
  const check = useTokenCheck();
  const connect = useConnect(check, onConnected);
  return (
    <>
      <LostHeader />
      <RenewCard check={check}>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[22px] font-extrabold">{t('restore.card.title')}</h2>
          <p className="text-ink2">{t('restore.card.intro')}</p>
        </div>
      </RenewCard>
      {connect.saveError === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {t(connect.saveError)}
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={check.state.kind !== 'verified'}
          onClick={connect.start}
          className={PRIMARY}
        >
          <span>{t('restore.token.continue')}</span>
          <ArrowIcon className="size-[18px] ltr:-scale-x-100" />
        </button>
      </div>
    </>
  );
}
