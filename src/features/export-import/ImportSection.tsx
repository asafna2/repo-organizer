// The import half of the backup panel (T3.13, FR-05): the mode (merge by default, or replace with
// a warning), the file field, then the preview of what the import would do per collection, the
// confirmation, and after it the undo with its warning. A refusal is an alert with the reason.
// Review M3: the focus moves to each next step (the new file field after a choice or Cancel, the
// preview heading, the outcome). Review M4: a status region that stays on the page announces the
// work and the outcome. Review L10: the replace warning describes the Replace choice.
import { useEffect, useId, useRef, useState, type ReactElement, type RefObject } from 'react';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { useT } from '@/shared/i18n/use-t';
import type { CollectionPreview, ImportMode, ImportPreview } from './import-preview';
import { COLLECTION_LABELS, importErrorParams } from './import-errors';
import { useImport, type ImportDeps, type ImportStep } from './use-import';
import { USER_DATA_COLLECTIONS, type UserDataCollection } from './user-data-snapshot';

const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink';
const PRIMARY =
  'min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv disabled:cursor-default disabled:opacity-60';
const MODES: readonly ImportMode[] = ['merge', 'replace'];

type Import = ReturnType<typeof useImport>;
type Counts = CollectionPreview;
type FocusTarget = 'file' | 'status' | null;

function ModeChoice({
  value,
  onChange,
}: {
  value: ImportMode;
  onChange: (mode: ImportMode) => void;
}) {
  const { t } = useT();
  const name = useId();
  const warningId = `${name}-warning`;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-bold">{t('import.mode')}</legend>
      {MODES.map((mode) => (
        <label key={mode} className="flex min-h-11 cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={name}
            value={mode}
            checked={value === mode}
            aria-describedby={mode === 'replace' ? warningId : undefined}
            onChange={() => {
              onChange(mode);
            }}
            className="size-[18px]"
          />
          {t(mode === 'merge' ? 'import.mode.merge' : 'import.mode.replace')}
        </label>
      ))}
      <p id={warningId} hidden={value !== 'replace'} className="text-sm font-bold">
        {t('import.replaceWarning')}
      </p>
    </fieldset>
  );
}

/** One collection of the preview; removals show whenever there are some (merge or replace). */
function PreviewRow({ collection, counts }: { collection: UserDataCollection; counts: Counts }) {
  const { t } = useT();
  const key = counts.removed > 0 ? 'import.preview.rowRemoved' : 'import.preview.row';
  return <li>{t(key, { collection: t(COLLECTION_LABELS[collection]), ...counts })}</li>;
}

/**
 * Phase 4 review L1: the folders a merge's tree repair moves or renames (PRD R25). Review M5: the
 * repositories and folders left past the link cap, where adding a link is refused.
 */
function PreviewNotes({ preview }: { readonly preview: ImportPreview }) {
  const { t } = useT();
  const max = USER_DATA_LIMITS.linksPerOwner;
  return (
    <>
      {preview.treeRepairs === 0 ? null : (
        <p className="text-sm">{t('import.preview.treeRepairs', { count: preview.treeRepairs })}</p>
      )}
      {preview.crowdedLinkOwners === 0 ? null : (
        <p className="text-sm">
          {t('import.preview.crowdedLinks', { count: preview.crowdedLinkOwners, max })}
        </p>
      )}
    </>
  );
}

function Preview(props: {
  readonly preview: ImportPreview;
  readonly current: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const { t } = useT();
  const { preview } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="flex flex-col gap-2 border-2 border-frame p-4">
      <h3 ref={heading} tabIndex={-1} className="font-display text-[19px] font-normal">
        {t('import.preview')}
      </h3>
      <p className="text-sm text-ink2">
        {t('import.preview.from', { version: preview.appVersion })}
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {USER_DATA_COLLECTIONS.map((collection) => (
          <PreviewRow
            key={collection}
            collection={collection}
            counts={preview.collections[collection]}
          />
        ))}
      </ul>
      {preview.unknownRepos === 0 ? null : (
        <p className="text-sm">{t('import.preview.unknown', { count: preview.unknownRepos })}</p>
      )}
      <PreviewNotes preview={preview} />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!props.current}
          onClick={props.onConfirm}
          className={PRIMARY}
        >
          {t('import.confirm')}
        </button>
        <button type="button" onClick={props.onCancel} className={BUTTON}>
          {t('import.cancel')}
        </button>
      </div>
    </div>
  );
}

function Outcome(props: { readonly flow: Import; readonly focus: (to: FocusTarget) => void }) {
  const { t } = useT();
  const { flow, focus } = props;
  const { step } = flow;
  if (step.kind === 'refused') {
    return (
      <p role="alert" className="font-bold text-danger">
        {t(step.error.messageKey, importErrorParams(step.error, t))}
      </p>
    );
  }
  if (step.kind === 'preview') {
    const confirm = () => {
      focus('status');
      void flow.confirm();
    };
    const cancel = () => {
      focus('file');
      flow.cancel();
    };
    const current = step.mode === flow.mode;
    return (
      <Preview preview={step.preview} {...{ current }} onConfirm={confirm} onCancel={cancel} />
    );
  }
  return step.kind === 'done' ? (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-ink2">{t('import.undoWarning')}</p>
      <button
        type="button"
        onClick={() => {
          focus('status');
          void flow.undo();
        }}
        className={BUTTON}
      >
        {t('import.undo')}
      </button>
    </div>
  ) : null;
}

function statusText(step: ImportStep, t: ReturnType<typeof useT>['t']): string {
  switch (step.kind) {
    case 'busy':
      return t('import.working');
    case 'done':
      return t('import.done');
    case 'undone':
      return t('import.undone');
    default:
      return '';
  }
}

/** Moves the focus once to the target an action asked for, after the next render. */
function useFocusAfter(
  file: RefObject<HTMLInputElement | null>,
  status: RefObject<HTMLParagraphElement | null>,
) {
  const target = useRef<FocusTarget>(null);
  useEffect(() => {
    const to = target.current;
    target.current = null;
    (to === 'file' ? file.current : to === 'status' ? status.current : null)?.focus();
  });
  return (to: FocusTarget): void => {
    target.current = to;
  };
}

export function ImportSection(props: ImportDeps): ReactElement {
  const { t } = useT();
  const fileId = useId();
  const flow = useImport(props);
  // A new field after each choice, so the same file can be chosen again.
  const [fieldKey, setFieldKey] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const focus = useFocusAfter(file, status);
  // An empty region stays in the accessibility tree but takes no room (review M4).
  const text = statusText(flow.step, t);
  return (
    <div className="flex flex-col gap-3">
      <ModeChoice value={flow.mode} onChange={flow.setMode} />
      <div className="flex flex-col gap-1">
        <label htmlFor={fileId} className="font-bold">
          {t('import.file')}
        </label>
        <input
          key={fieldKey}
          ref={file}
          id={fileId}
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            setFieldKey((key) => key + 1);
            focus('file');
            if (chosen !== undefined) {
              void flow.choose(chosen);
            }
          }}
          className="text-sm"
        />
      </div>
      <p ref={status} role="status" tabIndex={-1} className={text === '' ? 'sr-only' : ''}>
        {text}
      </p>
      <Outcome flow={flow} focus={focus} />
    </div>
  );
}
