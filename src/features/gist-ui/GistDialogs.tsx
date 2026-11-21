// T8.09, SettingsActions.dc.html: the dialogs of "More actions" (shared/ui/Dialog.tsx keeps the
// focus inside and closes on Escape).
// - The backup chooser: the backups of gist/listBackups, newest first, each named by its date and
//   by its kind (before restore, before sync, or the first backup, kept always), then what a
//   restore does (gist.restore.notice) and "Restore".
// - The delete confirmation: an alert dialog, since the gist and its history go for good.
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { BUTTON, DANGER, PRIMARY } from './gist-ui-style';
import type { GistBackupView, GistSync } from './use-gist-sync';

/**
 * Re-review L5: the kinds as gist-backups.ts keeps them. Before a restore; the oldest pinned (the
 * data from before the first sync, kept always); every other one was taken before a sync (a
 * rolling backup before a merge writes, or a newer pinned one when sync was turned on).
 */
function kindOf(backup: GistBackupView, firstPinned: string | undefined): MessageKey {
  if (backup.beforeRestore) {
    return 'gistUi.restore.beforeRestore';
  }
  return backup.pinned && backup.id === firstPinned
    ? 'gistUi.restore.first'
    : 'gistUi.restore.beforeSync';
}

function BackupChoices(props: {
  readonly backups: readonly GistBackupView[];
  readonly chosen: string | null;
  readonly onChoose: (id: string) => void;
}): ReactElement {
  const { t, locale } = useT();
  const name = useId();
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const firstPinned = props.backups.filter((backup) => backup.pinned).at(-1)?.id;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-bold">{t('gistUi.restore.legend')}</legend>
      {props.backups.map((backup) => {
        const kindId = `${name}-${backup.id}`;
        return (
          <label
            key={backup.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 border-2 border-frame px-3 has-checked:bg-soft"
          >
            <input
              type="radio"
              name={name}
              checked={props.chosen === backup.id}
              aria-describedby={kindId}
              onChange={() => {
                props.onChoose(backup.id);
              }}
              className="size-5 accent-current"
            />
            <span className="font-bold">{format.format(Date.parse(backup.createdAt))}</span>
            <span id={kindId} className="text-ink2">
              {t(kindOf(backup, firstPinned))}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** The list while it loads, after it failed (with "Try again"), empty, or to choose from. */
function BackupList(props: {
  readonly gist: GistSync;
  readonly chosen: string | null;
  readonly onChoose: (id: string) => void;
}): ReactElement {
  const { t } = useT();
  const { backups } = props.gist;
  if (backups === null) {
    return props.gist.errors.dialog === undefined ? (
      <p>{t('gistUi.loading')}</p>
    ) : (
      <div>
        <button
          type="button"
          onClick={() => {
            void props.gist.loadBackups();
          }}
          className={BUTTON}
        >
          {t('gistUi.retry')}
        </button>
      </div>
    );
  }
  return backups.length === 0 ? (
    <p>{t('gistUi.restore.none')}</p>
  ) : (
    <BackupChoices backups={backups} chosen={props.chosen} onChoose={props.onChoose} />
  );
}

/** The key of a refused action, as an alert; nothing without one. */
export function ActionError({ error }: { readonly error: MessageKey | null }): ReactElement | null {
  const { t } = useT();
  return error === null ? null : (
    <p role="alert" className="font-bold text-danger">
      {t(error)}
    </p>
  );
}

export function RestoreBackupDialog(props: {
  readonly gist: GistSync;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useT();
  const { gist } = props;
  const [chosen, setChosen] = useState<string | null>(null);
  // loadBackups clears the dialog's surface and reads the list anew (UI review M2, L1).
  const load = useRef(gist.loadBackups);
  useEffect(() => {
    void load.current();
  }, []);
  const selected = chosen ?? gist.backups?.[0]?.id ?? null;
  const restore = () => {
    if (selected !== null) {
      void gist.restore(selected).then((done) => {
        if (done) {
          props.onClose();
        }
      });
    }
  };
  return (
    <Dialog title={t('gistUi.restore.title')} onClose={props.onClose}>
      <BackupList gist={gist} chosen={selected} onChoose={setChosen} />
      <p className="border-2 border-frame bg-sticker-butter p-4 leading-relaxed text-sticker-ink">
        {t('gist.restore.notice')}
      </p>
      <ActionError error={gist.errors.dialog ?? null} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={gist.backups === null || selected === null || gist.busy !== null}
          onClick={restore}
          className={PRIMARY}
        >
          {t('gistUi.restore.confirm')}
        </button>
        <button type="button" onClick={props.onClose} className={BUTTON}>
          {t('gistUi.cancel')}
        </button>
      </div>
    </Dialog>
  );
}

export function DeleteGistDialog(props: {
  readonly gist: GistSync;
  readonly onClose: () => void;
  /** After the gist is deleted ("Delete and turn on again" goes on to the steps). */
  readonly onDeleted?: () => void;
}): ReactElement {
  const { t } = useT();
  const cancel = useRef<HTMLButtonElement>(null);
  const clear = useRef(props.gist.clearError);
  useEffect(() => {
    // UI review M2: a failure of an earlier action is not this dialog's.
    clear.current('dialog');
  }, []);
  const { gist } = props;
  return (
    <Dialog
      role="alertdialog"
      title={t('gistUi.delete.title')}
      description={t('gistUi.delete.body')}
      onClose={props.onClose}
      initialFocus={cancel}
    >
      <ActionError error={gist.errors.dialog ?? null} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={gist.busy !== null}
          onClick={() => {
            void gist.deleteGist().then((done) => {
              if (done) {
                props.onClose();
                props.onDeleted?.();
              }
            });
          }}
          className={DANGER}
        >
          {t('gistUi.delete.confirm')}
        </button>
        <button ref={cancel} type="button" onClick={props.onClose} className={BUTTON}>
          {t('gistUi.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
