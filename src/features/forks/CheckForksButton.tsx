// Round 3, the user's item 17: "Check now" for the status of own forks (`forks/refresh`): one
// fork from its details, or every own fork from beside the filter. The background checks them
// with the stored token; the new status reaches the dashboard through liveQuery, so the button
// only waits, says "Checking…", and shows a failure.
import { useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';

export interface CheckForksButtonProps {
  /** The fork to check; every own fork without one. */
  readonly repoId?: number;
  readonly labelKey: 'fork.checkNow' | 'fork.checkAll';
  readonly className: string;
}

export function CheckForksButton(props: CheckForksButtonProps): ReactElement {
  const { repoId, className } = props;
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const check = (): void => {
    setBusy(true);
    void sendMessage('forks/refresh', repoId === undefined ? {} : { repoId }).then((answer) => {
      setBusy(false);
      setError(answer.success ? null : answer.error);
    });
  };
  return (
    <>
      <button type="button" onClick={check} disabled={busy} className={className}>
        {t(busy ? 'fork.checking' : props.labelKey)}
      </button>
      {error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(error)}
        </p>
      )}
    </>
  );
}
