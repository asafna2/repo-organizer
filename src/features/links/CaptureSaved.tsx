// After a capture was saved (T7.17, T7.18, Capture.dc.html): where it went, which destination
// refused it and why, and in the popup "Undo" and "Open in dashboard". The `#/capture` page says it
// finishes instead: that it closes, or (UI review L6) that it goes back to the dashboard route it
// came from, by the rule capture-finish.ts follows.
import type { ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon, CheckIcon } from '@/shared/ui/icons';
import { finishesBack } from './capture-finish';

export interface RefusedGroup {
  readonly messageKey: MessageKey;
  readonly names: readonly string[];
}

/** The destinations that refused the link, one line per reason. */
export function Refusals({ groups }: { readonly groups: readonly RefusedGroup[] }) {
  const { t } = useT();
  if (groups.length === 0) {
    return null;
  }
  return (
    <div role="alert" className="flex flex-col gap-1 text-sm font-bold text-danger">
      {groups.map((group) => (
        <p key={group.messageKey}>
          {t('capture.failedTo', { targets: group.names.join(', '), reason: t(group.messageKey) })}
        </p>
      ))}
    </div>
  );
}

export interface CaptureSavedProps {
  readonly savedNames: readonly string[];
  /** The `#/capture` page: no undo, it finishes on its own. */
  readonly finishing: boolean;
  readonly onUndo: () => void;
  readonly onOpen: () => void;
}

const BUTTON = 'inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 px-4 font-bold';

function titleOf(finishing: boolean): MessageKey {
  if (!finishing) {
    return 'capture.savedTitle';
  }
  return finishesBack() ? 'capture.goingBack' : 'capture.closing';
}

export function CaptureSaved(props: CaptureSavedProps): ReactElement {
  const { t } = useT();
  return (
    <div role="status" className="flex flex-col gap-3 border-[1.5px] border-frame p-4">
      <span className="flex items-center gap-2.5 font-display text-[19px]">
        <span
          aria-hidden="true"
          className="inline-flex size-7 items-center justify-center bg-inv text-inv"
        >
          <CheckIcon className="size-[18px]" />
        </span>
        <span>{t(titleOf(props.finishing))}</span>
      </span>
      <span className="text-sm text-ink2">
        {t('capture.savedTo', { targets: props.savedNames.join(', ') })}
      </span>
      {props.finishing ? null : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={props.onUndo}
            className={`${BUTTON} border-frame bg-bg text-ink`}
          >
            {t('capture.undo')}
          </button>
          <button
            type="button"
            onClick={props.onOpen}
            className={`${BUTTON} border-inv bg-inv text-inv`}
          >
            <span>{t('capture.openInDashboard')}</span>
            <ArrowIcon className="size-4 ltr:-scale-x-100" />
          </button>
        </div>
      )}
    </div>
  );
}
