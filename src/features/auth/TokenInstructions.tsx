// T2.16, PRD 3.9 and 3.10: how to create the fine-grained token: GitHub's creation page, the
// repository access to choose (G4 interim default: all repositories) and the permissions and
// expiration (90 days at most). The link opens GitHub in a new tab; nothing is fetched from it.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ExternalIcon } from '@/shared/ui/icons';

export const TOKEN_CREATION_URL = 'https://github.com/settings/personal-access-tokens/new';

function Step({ index, children }: { readonly index: number; readonly children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-3.5 border-b border-line py-3.5">
      <span
        aria-hidden="true"
        className="min-w-[26px] flex-none font-mono text-[13px] font-bold text-ink3"
      >
        {String(index).padStart(2, '0')}
      </span>
      <div className="flex min-w-0 flex-col items-start gap-2.5">{children}</div>
    </li>
  );
}

export function TokenInstructions(): ReactElement {
  const { t } = useT();
  return (
    <ol className="flex flex-col border-t border-line">
      <Step index={1}>
        <span>{t('token.steps.create')}</span>
        <a
          href={TOKEN_CREATION_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 border-2 border-frame bg-bg px-3.5 text-[14.5px] font-bold text-ink no-underline"
        >
          <span>{t('token.steps.createLink')}</span>
          <ExternalIcon className="size-[15px]" />
          <span className="sr-only">{t('common.newTab')}</span>
        </a>
      </Step>
      <Step index={2}>
        {/* GitHub's own labels, as they appear on its token page. */}
        <span>
          {t('token.steps.access', { section: 'Repository access', choice: 'All repositories' })}
        </span>
      </Step>
      <Step index={3}>
        <span>{t('token.steps.permissions')}</span>
      </Step>
    </ol>
  );
}
