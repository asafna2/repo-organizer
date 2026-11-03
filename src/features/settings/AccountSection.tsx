// T2.16: the GitHub account in the settings: who the token belongs to and whether private repos
// came back, a way to replace the token (the onboarding token step) and to forget it. Forgetting
// it also stops a running sync (security review L6); the synced repos stay in this browser.
import { useId, useState, type ReactElement } from 'react';
import type { AuthProfile } from '@/features/auth/token-schema';
import { useAuthStatus } from '@/features/auth/use-auth-status';
import { useT } from '@/shared/i18n/use-t';

export interface AccountSectionProps {
  readonly onNavigate: (route: string) => void;
}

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

export function AccountSection({ onNavigate }: AccountSectionProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const auth = useAuthStatus();
  const [disconnected, setDisconnected] = useState(false);
  const connected = auth.status === 'connected';

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('settings.account')}
      </h2>
      {disconnected ? <p role="status">{t('settings.account.disconnected')}</p> : null}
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
                void auth.disconnect().then(setDisconnected);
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
