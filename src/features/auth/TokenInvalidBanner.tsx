// T2.15, PRD 3.5: after GitHub answered 401, syncing stops and the local data stays; the banner
// says so and leads to connecting a token again: renewing it (D62, the library's backup alerts
// show it while the Gist sync is off).
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';

export interface TokenInvalidBannerProps {
  readonly onReconnect: () => void;
}

export function TokenInvalidBanner({ onReconnect }: TokenInvalidBannerProps): ReactElement {
  const { t } = useT();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 border-2 border-frame bg-soft p-4"
    >
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <p className="font-bold text-danger">{t('auth.invalid.title')}</p>
        <p>{t('auth.invalid.body')}</p>
      </div>
      <button
        type="button"
        onClick={onReconnect}
        className="min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv"
      >
        {t('auth.invalid.action')}
      </button>
    </div>
  );
}
