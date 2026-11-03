// T4.20, FR-20 (Main.dc.html): the head of the library filtered by one owner: the kicker, the
// owner's login with the number of repositories shown, what the group is, and a link to the
// owner on GitHub (a plain link: nothing is fetched).
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ExternalIcon } from '@/shared/ui/icons';

export interface OwnerHeadProps {
  /** A GitHub login, as the hash's `owner` filter validated it. */
  readonly login: string;
  readonly count: number;
}

export function OwnerHead({ login, count }: OwnerHeadProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('owners.kicker')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1 className="font-mono text-[clamp(32px,4.5vw,48px)] leading-[1.05] font-bold [overflow-wrap:anywhere]">
          <bdi dir="ltr">{login}</bdi>
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <p className="max-w-[64ch] text-base text-ink2">{t('owners.sub')}</p>
      <a
        href={`https://github.com/${encodeURIComponent(login)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 self-start font-bold underline underline-offset-3"
      >
        <span>{t('owners.link', { login })}</span>
        <ExternalIcon className="size-[15px]" />
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
    </div>
  );
}
