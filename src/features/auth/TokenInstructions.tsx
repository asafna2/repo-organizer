// T2.16, PRD 3.9 and 3.10: how to create the fine-grained token: GitHub's creation page, the
// repository access to choose (G4 interim default: all repositories) and the permissions and
// expiration (90 days at most). The link opens GitHub in a new tab; nothing is fetched from it.
// Try-out 2026-11-08: the steps follow GitHub's form in its order (name and expiration, repository
// access, the Repositories tab, the Account tab, Generate token), name each tab and its "Add
// permissions" button, and use GitHub's level names: the user looked for Starring under the
// Repositories tab. A dated name keeps a second token from taking the name of the first.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ExternalIcon } from '@/shared/ui/icons';
import { useNow } from '@/shared/time/use-now';
import { systemTimeZone, wallTimeOf } from '@/shared/time/zoned-time';

export const TOKEN_CREATION_URL = 'https://github.com/settings/personal-access-tokens/new';

// GitHub's own labels, as they appear on its token page (in English, like the permission names).
const GITHUB = {
  accessSection: 'Repository access',
  allRepos: 'All repositories',
  reposTab: 'Repositories',
  accountTab: 'Account',
  addButton: 'Add permissions',
  readOnly: 'Read-only',
  generateButton: 'Generate token',
} as const;

/** "Repo Organizer 2026-11-08": a name with the local date, for the token name field. */
export function suggestedTokenName(now: number, timeZone: string = systemTimeZone()): string {
  const { year, month, day } = wallTimeOf(now, timeZone);
  const two = (value: number) => String(value).padStart(2, '0');
  return `Repo Organizer ${String(year)}-${two(month)}-${two(day)}`;
}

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

function CreateLink(): ReactElement {
  const { t } = useT();
  return (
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
  );
}

export function TokenInstructions(): ReactElement {
  const { t } = useT();
  const now = useNow();
  const tab = { button: GITHUB.addButton, level: GITHUB.readOnly };
  return (
    <ol aria-label={t('token.steps.label')} className="flex flex-col border-t border-line">
      <Step index={1}>
        <span>{t('token.steps.create')}</span>
        <CreateLink />
      </Step>
      <Step index={2}>
        <span>{t('token.steps.name', { name: suggestedTokenName(now) })}</span>
      </Step>
      <Step index={3}>
        <span>
          {t('token.steps.access', { section: GITHUB.accessSection, choice: GITHUB.allRepos })}
        </span>
      </Step>
      <Step index={4}>
        <span>
          {t('token.steps.repoTab', {
            ...{ ...tab, tab: GITHUB.reposTab, permission: 'Contents' },
            auto: `Metadata: ${GITHUB.readOnly}`,
          })}
        </span>
      </Step>
      <Step index={5}>
        <span>
          {t('token.steps.accountTab', { ...tab, tab: GITHUB.accountTab, permission: 'Starring' })}
        </span>
      </Step>
      <Step index={6}>
        <span>{t('token.steps.generate', { button: GITHUB.generateButton })}</span>
      </Step>
    </ol>
  );
}
