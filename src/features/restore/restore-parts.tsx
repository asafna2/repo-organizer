// D62: the pieces the restore screens share: GitHub's token page (where a token is renewed or
// given a permission), GitHub's own labels inside a sentence in mono bold (Main.dc.html), the
// framed card with the offset shadow, and the kicker above a title.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ExternalIcon } from '@/shared/ui/icons';

/** GitHub's list of fine-grained tokens, where a token is renewed or edited. */
export const TOKEN_SETTINGS_URL = 'https://github.com/settings/personal-access-tokens';

/** GitHub's own words on its token pages, in English as GitHub shows them. */
export const GITHUB = {
  tokenName: 'Repo Organizer',
  regenerate: 'Regenerate token',
  edit: 'Edit',
  accountTab: 'Account',
  addPermissions: 'Add permissions',
  gists: 'Gists',
  readWrite: 'Read and write',
  update: 'Update',
} as const;

export const CARD =
  'flex flex-col gap-4.5 border-2 border-frame bg-card p-6 shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]';
export const KICKER = 'text-[15px] font-bold text-danger';
export const SECONDARY_LINK =
  'inline-flex min-h-11 items-center gap-2 border-2 border-frame bg-bg px-4 font-bold text-ink no-underline';

/** A label of GitHub's inside a sentence, isolated from the text around it. */
export function GitHubLabel({ children }: { readonly children: ReactNode }): ReactElement {
  return <bdi className="font-mono text-[14px] font-bold">{children}</bdi>;
}

/** Opens GitHub's token page in a new tab. */
export function TokenPageLink(): ReactElement {
  const { t } = useT();
  return (
    <a
      href={TOKEN_SETTINGS_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={SECONDARY_LINK}
    >
      <span>{t('restore.card.openLink')}</span>
      <ExternalIcon className="size-[15px]" />
      <span className="sr-only">{t('common.newTab')}</span>
    </a>
  );
}
