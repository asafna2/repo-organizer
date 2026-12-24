// D62, R13: `#/onboarding/renew`, where the library's alerts and the token banner lead. Renewing
// on GitHub keeps the token's permissions, so the page is the restore's token card without the
// data-loss heading. Saving keeps the new token with its profile, starts an incremental sync and,
// while the backup is on, a Gist sync, so the backup goes on with the new token; then the library.
// The heading takes the focus, since the button that led here is gone.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { INTRO, PRIMARY, TITLE } from '@/features/auth/onboarding-style';
import { useTokenCheck, type TokenCheckApi } from '@/features/auth/use-token-check';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';
import { RenewCard } from './RenewCard';

interface Renew {
  readonly saving: boolean;
  readonly error: MessageKey | null;
  readonly save: () => void;
}

function useRenew(check: TokenCheckApi, onDone: () => void): Renew {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const run = async (): Promise<void> => {
    setSaving(true);
    const connected = await check.connect();
    if (!connected.success) {
      setSaving(false);
      setError(connected.error);
      return;
    }
    void sendMessage('sync/start', { mode: 'incremental' });
    const gist = await sendMessage('gist/status', {});
    if (gist.success && gist.data.status.enabled) {
      void sendMessage('gist/syncNow', {});
    }
    onDone();
  };
  return {
    saving,
    error,
    save: () => {
      void run();
    },
  };
}

export function RenewPage({ onDone }: { readonly onDone: () => void }): ReactElement {
  const { t } = useT();
  const check = useTokenCheck();
  const renew = useRenew(check, onDone);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <main className="px-[clamp(16px,4vw,28px)] pt-10 pb-16">
      <div className="mx-auto flex max-w-[760px] flex-col gap-7">
        <div className="flex flex-col gap-2.5">
          <h1 ref={title} tabIndex={-1} className={TITLE}>
            {t('restore.renew.title')}
          </h1>
          <p className={INTRO}>{t('restore.renew.intro')}</p>
        </div>
        <RenewCard check={check} />
        {renew.error === null ? null : (
          <p role="alert" className="font-bold text-danger">
            {t(renew.error)}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="button"
            disabled={check.state.kind !== 'verified' || renew.saving}
            onClick={renew.save}
            className={PRIMARY}
          >
            {t('restore.renew.save')}
          </button>
        </div>
      </div>
    </main>
  );
}
