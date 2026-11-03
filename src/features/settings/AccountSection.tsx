// T2.16: the GitHub account in the settings: who the token belongs to and whether private repos
// came back, a way to replace the token (the onboarding token step) and to forget it. Forgetting
// it also stops a running sync (security review L6); the synced repos stay in this browser.
// Review L8: a failed removal is said, and the removal note is in a status region that is there
// from the start (review M3); it shows only while no token is connected.
import { useId, useState, type ReactElement } from 'react';
import type { AuthProfile } from '@/features/auth/token-schema';
import { useAuthStatus } from '@/features/auth/use-auth-status';
import { useT } from '@/shared/i18n/use-t';

export interface AccountSectionProps {
  readonly onNavigate: (route: string) => void;
}

type Removal = 'none' | 'removed' | 'failed';

const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink';

function Profile({ profile }: { readonly profile: AuthProfile }): ReactElement {
  const { t } = useT();
  const access = profile.canReadPrivate
    ? 'settings.account.private'
    : 'settings.account.publicOnly';
  return (
    <>
      <p className="font-bold">{t('settings.account.connected', { login: profile.login })}</p>
      <p className="text-ink2">{t(access)}</p>
    </>
  );
}

/** The removal note (a status region from the start) and a failed removal (an alert). */
function RemovalNotes({
  removal,
  connected,
}: {
  readonly removal: Removal;
  readonly connected: boolean;
}) {
  const { t } = useT();
  return (
    <>
      <p role="status">
        {removal === 'removed' && !connected ? t('settings.account.disconnected') : null}
      </p>
      {removal === 'failed' ? (
        <p role="alert" className="font-bold text-danger">
          {t('settings.account.disconnectFailed')}
        </p>
      ) : null}
    </>
  );
}

export function AccountSection({ onNavigate }: AccountSectionProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const auth = useAuthStatus();
  const [removal, setRemoval] = useState<Removal>('none');
  const connected = auth.status === 'connected';

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('settings.account')}
      </h2>
      <RemovalNotes removal={removal} connected={connected} />
      {auth.status === 'missing' ? <p>{t('settings.account.none')}</p> : null}
      {connected && auth.profile !== null ? <Profile profile={auth.profile} /> : null}
      {auth.status === 'loading' ? null : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              // Review L7: replacing a token starts on the token step.
              onNavigate(connected ? '/onboarding/token' : '/onboarding');
            }}
            className={BUTTON}
          >
            {t(connected ? 'settings.account.replace' : 'settings.account.connect')}
          </button>
          {connected ? (
            <button
              type="button"
              onClick={() => {
                void auth.disconnect().then(
                  (cleared) => {
                    setRemoval(cleared ? 'removed' : 'failed');
                  },
                  () => {
                    setRemoval('failed');
                  },
                );
              }}
              className={`${BUTTON} text-danger`}
            >
              {t('settings.account.disconnect')}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
