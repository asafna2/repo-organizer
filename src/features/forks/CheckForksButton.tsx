// Round 3, the user's item 17: "Check now" for the status of own forks (`forks/refresh`): one
// fork from its details, or every own fork from beside the filter. The background checks them
// with the stored token; the new status reaches the dashboard through liveQuery, so the button
// only waits, says "Checking…", and shows a failure. Code review L4 (round 3): it also says when
// some forks could not be checked, or when the run stopped early (GitHub's limit, a network
// failure), since the statuses alone would not show it. D63: what sits beside the button (the
// fork's "Open the original") shares its row, above what the check says.
import { useState, type ReactElement, type ReactNode } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';

export interface CheckForksButtonProps {
  /** The fork to check; every own fork without one. */
  readonly repoId?: number;
  readonly labelKey: 'fork.checkNow' | 'fork.checkAll';
  readonly className: string;
  /** D63: buttons after this one, in one row with it (`rowClassName`). */
  readonly beside?: ReactNode;
  readonly rowClassName?: string;
}

interface Outcome {
  readonly failed: number;
  readonly stopped: boolean;
}

/** What the check could not do, or null when it did everything. */
function outcomeText(t: Translate, outcome: Outcome | null): string | null {
  if (outcome === null) {
    return null;
  }
  if (outcome.failed > 0) {
    return t('fork.checkFailed', { count: outcome.failed });
  }
  return outcome.stopped ? t('fork.checkStopped') : null;
}

export function CheckForksButton(props: CheckForksButtonProps): ReactElement {
  const { repoId, className } = props;
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const check = (): void => {
    setBusy(true);
    setOutcome(null);
    void sendMessage('forks/refresh', repoId === undefined ? {} : { repoId }).then((answer) => {
      setBusy(false);
      setError(answer.success ? null : answer.error);
      setOutcome(answer.success ? answer.data : null);
    });
  };
  const said = outcomeText(t, outcome);
  const button = (
    <button type="button" onClick={check} disabled={busy} className={className}>
      {t(busy ? 'fork.checking' : props.labelKey)}
    </button>
  );
  return (
    <>
      {props.beside === undefined || props.beside === null ? (
        button
      ) : (
        <div className={props.rowClassName}>
          {button}
          {props.beside}
        </div>
      )}
      {error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(error)}
        </p>
      )}
      {said === null ? null : (
        <p role="status" className="text-sm text-ink2">
          {said}
        </p>
      )}
    </>
  );
}
