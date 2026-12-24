// D62, R4 (Main.dc.html): renewing the token on GitHub. Regenerating a fine-grained token keeps
// its permissions, so four steps on GitHub's token page are enough; the check and its results are
// the onboarding's (TokenForm). A warning against sharing the token, and the full token step for
// a user whose token is no longer in GitHub's list. The caller puts its heading at the top.
import type { ReactElement, ReactNode } from 'react';
import { TokenForm } from '@/features/auth/TokenForm';
import type { TokenCheckApi } from '@/features/auth/use-token-check';
import { RichMessage } from '@/shared/i18n/RichMessage';
import { useT } from '@/shared/i18n/use-t';
import { WarningIcon } from '@/shared/ui/icons';
import { CARD, GITHUB, GitHubLabel, TokenPageLink } from './restore-parts';

/** The full token step, with the permissions table, for a token that has to be made anew. */
const NEW_TOKEN_ROUTE = '#/onboarding/token';

function Step({ index, children }: { readonly index: number; readonly children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-[26px] flex-none items-center justify-center border-2 border-frame font-mono text-[13px]"
      >
        {String(index)}
      </span>
      {children}
    </li>
  );
}

function RenewSteps(): ReactElement {
  const { t } = useT();
  const regenerate = <GitHubLabel>{GITHUB.regenerate}</GitHubLabel>;
  return (
    <ol aria-label={t('token.steps.label')} className="flex flex-col gap-3">
      <Step index={1}>
        <span>{t('restore.card.open')}</span>
        <TokenPageLink />
      </Step>
      <Step index={2}>
        <span>
          <RichMessage
            text={t('restore.card.pick')}
            slots={{ name: <GitHubLabel>{GITHUB.tokenName}</GitHubLabel> }}
          />
        </span>
      </Step>
      <Step index={3}>
        <span>
          <RichMessage text={t('restore.card.regenerate')} slots={{ button: regenerate }} />
        </span>
      </Step>
      <Step index={4}>
        <span>{t('restore.card.paste')}</span>
      </Step>
    </ol>
  );
}

export interface RenewCardProps {
  readonly check: TokenCheckApi;
  /** The heading of the card, if it has one. */
  readonly children?: ReactNode;
}

export function RenewCard({ check, children }: RenewCardProps): ReactElement {
  const { t } = useT();
  const create = (
    <a href={NEW_TOKEN_ROUTE} className="font-bold text-ink underline underline-offset-3">
      {t('restore.card.createLink')}
    </a>
  );
  return (
    <section className={CARD}>
      {children}
      <RenewSteps />
      <TokenForm check={check} />
      <p className="flex items-start gap-2.5 bg-soft px-3.5 py-3 text-[15px]">
        <WarningIcon className="mt-0.5 size-5" />
        <span>{t('restore.card.warning')}</span>
      </p>
      <p className="text-[15px] text-ink2">
        <RichMessage text={t('restore.card.create')} slots={{ link: create }} />
      </p>
    </section>
  );
}
