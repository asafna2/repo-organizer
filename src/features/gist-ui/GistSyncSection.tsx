// T8.09 (FR-13, PRD 3.7): the "Sync between devices" section of the settings, as in the approved
// mockups. While sync is off it shows the three steps of turning it on; while it is on, the
// status row with its menu, the alerts and the notes to review (GistSyncViews.tsx). The dialogs
// of the menu and of the alerts open here.
import { useEffect, useId, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { BUTTON } from './gist-ui-style';
import { ActionError, DeleteGistDialog, RestoreBackupDialog } from './GistDialogs';
import { OffView, OnView, type GistDialog } from './GistSyncViews';
import { useGistSync, type GistSync } from './use-gist-sync';

export interface GistSyncSectionProps {
  /** The time relative dates are measured from. */
  readonly now?: number;
  readonly onNavigate: (route: string) => void;
}

/** The state before it comes (UI review M4): loading, or why it failed with "Try again". */
function StatusLoad({ gist }: { readonly gist: GistSync }): ReactElement {
  const { t } = useT();
  return gist.statusError === null ? (
    <p>{t('gistUi.loading')}</p>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <ActionError error={gist.statusError} />
      <button type="button" onClick={gist.refresh} className={BUTTON}>
        {t('gistUi.retry')}
      </button>
    </div>
  );
}

/**
 * UI review M5: when sync turns off from here (Turn off, a deletion, a restore), "More actions"
 * goes with the on view; the focus moves to the section's heading, not to the page. It waits a
 * turn, so a closing dialog's own return of the focus comes first. Not when the steps open at
 * the confirmation, whose heading takes the focus.
 */
function useFocusWhenOff(
  enabled: boolean | undefined,
  heading: RefObject<HTMLHeadingElement | null>,
  skip: boolean,
): void {
  const was = useRef(enabled);
  useEffect(() => {
    const turnedOff = was.current === true && enabled === false;
    was.current = enabled;
    if (!turnedOff || skip) {
      return undefined;
    }
    const timer = setTimeout(() => {
      heading.current?.focus();
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [enabled, heading, skip]);
}

/**
 * Re-review N4: "Delete and turn on again" opens the steps at step 3 for that re-enable only. The
 * flag is dropped as soon as sync shows on, whatever turned it on, so a later turn off opens at
 * step 1 again. It is adjusted while rendering (React's pattern for a value that changed), not in
 * an effect.
 */
function useReEnable(enabled: boolean | undefined): readonly [boolean, () => void] {
  const [reEnable, setReEnable] = useState(false);
  const [seen, setSeen] = useState(enabled);
  if (enabled !== seen) {
    setSeen(enabled);
    if (enabled === true) {
      setReEnable(false);
    }
  }
  return [
    reEnable,
    () => {
      setReEnable(true);
    },
  ];
}

export function GistSyncSection({ now: given, onNavigate }: GistSyncSectionProps): ReactElement {
  const ticking = useNow();
  const now = given ?? ticking;
  const { t } = useT();
  const titleId = useId();
  const gist = useGistSync();
  const [dialog, setDialog] = useState<GistDialog>(null);
  const { status } = gist;
  const [reEnable, startReEnable] = useReEnable(status?.enabled);
  const heading = useRef<HTMLHeadingElement>(null);
  useFocusWhenOff(status?.enabled, heading, reEnable);
  const close = () => {
    setDialog(null);
  };
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      {/* There from the start, so the notice after a restore is announced (UI review). */}
      <p role="status" className="sr-only">
        {gist.restored ? t('gistUi.restored.body') : ''}
      </p>
      <h2 id={titleId} ref={heading} tabIndex={-1} className="font-display text-[26px]">
        {t('gistUi.title')}
      </h2>
      {status === null ? (
        <StatusLoad gist={gist} />
      ) : status.enabled ? (
        <OnView gist={gist} now={now} onNavigate={onNavigate} onDialog={setDialog} />
      ) : (
        <OffView
          // A late "delete" answer still opens step 3 if the steps showed first (re-review N4).
          key={reEnable ? 'reEnable' : 'off'}
          gist={gist}
          onNavigate={onNavigate}
          onDialog={setDialog}
          startAtConfirm={reEnable}
        />
      )}
      {dialog === 'restore' ? <RestoreBackupDialog gist={gist} onClose={close} /> : null}
      {dialog === 'delete' ? <DeleteGistDialog gist={gist} onClose={close} /> : null}
      {dialog === 'reset' ? (
        <DeleteGistDialog gist={gist} onClose={close} onDeleted={startReEnable} />
      ) : null}
    </section>
  );
}
