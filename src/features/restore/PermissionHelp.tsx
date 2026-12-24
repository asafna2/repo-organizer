// D62, R6 (Alerts.dc.html item 4): how to give the token the Gists permission on GitHub's token
// page: edit the token, add Gists on the Account tab, Read and write, Update. The block stands in
// step 2 when the token could not read the backup (its heading is then the step's h1) or could
// not use it on restoring (an h2 below the buttons). "Check again" looks for the backup anew with
// the same stored token, since editing a fine-grained token keeps its value.
import { useId, type ReactElement } from 'react';
import { PRIMARY } from '@/features/auth/onboarding-style';
import { RichMessage } from '@/shared/i18n/RichMessage';
import { useT } from '@/shared/i18n/use-t';
import { CARD, GITHUB, GitHubLabel, TokenPageLink } from './restore-parts';

export function PermissionSteps(): ReactElement {
  const { t } = useT();
  const label = (text: string) => <GitHubLabel>{text}</GitHubLabel>;
  return (
    <ol className="flex list-decimal flex-col gap-1.5 ps-5.5">
      <li>
        <RichMessage text={t('restore.permission.edit')} slots={{ button: label(GITHUB.edit) }} />
      </li>
      <li>
        <RichMessage
          text={t('restore.permission.add')}
          slots={{
            tab: label(GITHUB.accountTab),
            button: label(GITHUB.addPermissions),
            permission: label(GITHUB.gists),
          }}
        />
      </li>
      <li>
        <RichMessage
          text={t('restore.permission.level')}
          slots={{ level: label(GITHUB.readWrite), button: label(GITHUB.update) }}
        />
      </li>
    </ol>
  );
}

export interface PermissionHelpProps {
  /** 1 when the block is what the step shows, 2 below the restore button. */
  readonly level: 1 | 2;
  readonly onRetry: () => void;
}

export function PermissionHelp({ level, onRetry }: PermissionHelpProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <section role="alert" aria-labelledby={id} className={`${CARD} gap-3`}>
      <div className="flex flex-col gap-1">
        <Heading
          id={id}
          tabIndex={level === 1 ? -1 : undefined}
          className="text-[19px] font-extrabold text-danger"
        >
          {t('restore.permission.title')}
        </Heading>
        <p>
          <RichMessage
            text={t('restore.permission.body')}
            slots={{ permission: <GitHubLabel>{GITHUB.gists}</GitHubLabel> }}
          />
        </p>
      </div>
      <PermissionSteps />
      <div className="mt-1 flex flex-wrap gap-3">
        <button type="button" onClick={onRetry} className={PRIMARY}>
          {t('restore.backup.retry')}
        </button>
        <TokenPageLink />
      </div>
    </section>
  );
}
