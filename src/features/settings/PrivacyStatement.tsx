// T2.16, FR-15, PRD 3.10: the honest statement shown in onboarding and in the settings: no
// server and no analytics, and the token is hidden, not secret (obscured with a key that is
// stored next to it), with what never happens to it and where to revoke it.
import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { TranslateParams } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { CloseIcon, ExternalIcon } from '@/shared/ui/icons';

export const TOKEN_SETTINGS_URL = 'https://github.com/settings/personal-access-tokens';

const NEVER: readonly (readonly [MessageKey, TranslateParams])[] = [
  ['privacy.never.server', { host: 'api.github.com' }],
  ['privacy.never.export', {}],
  ['privacy.never.pages', { host: 'github.com' }],
];

function ShieldIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      strokeWidth={2}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className="size-[22px] flex-none fill-none stroke-current"
    >
      <path d="M12 3.5 19 6v6c0 4.2-2.9 7.4-7 8.5-4.1-1.1-7-4.3-7-8.5V6l7-2.5Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </svg>
  );
}

export function PrivacyStatement(): ReactElement {
  const { t } = useT();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3.5 border-[1.5px] border-frame bg-card px-[clamp(16px,2.5vw,24px)] py-[22px]"
    >
      <div className="flex items-center gap-2.5">
        <ShieldIcon />
        <h2 id={titleId} className="font-display text-[19px] leading-[1.3]">
          {t('privacy.title')}
        </h2>
      </div>
      <p className="font-bold leading-[1.6]">{t('privacy.noServer')}</p>
      <h3 className="font-display text-[17px]">{t('privacy.tokenTitle')}</h3>
      <p className="leading-[1.6]">{t('privacy.tokenBody')}</p>
      <ul className="flex flex-col border-t border-line text-[14.5px]">
        {NEVER.map(([key, params]) => (
          <li key={key} className="flex min-h-10 items-center gap-2.5 border-b border-line py-2">
            <CloseIcon className="size-[15px]" />
            <span className="min-w-0">{t(key, params)}</span>
          </li>
        ))}
      </ul>
      <a
        href={TOKEN_SETTINGS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 self-start text-[14.5px] font-bold text-ink"
      >
        <span className="underline underline-offset-3">{t('privacy.manage')}</span>
        <ExternalIcon className="size-[15px]" />
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
    </section>
  );
}
