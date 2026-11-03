// The import half of the backup panel (T3.13, FR-05): the mode (merge by default, or replace with
// a warning), the file field, then the preview of what the import would do per collection, the
// confirmation, and after it the undo with its warning. A refusal is an alert with the reason.
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { CollectionPreview, ImportMode, ImportPreview } from './import-preview';
import { COLLECTION_LABELS, importErrorParams } from './import-errors';
import { useImport, type ImportDeps } from './use-import';
import { USER_DATA_COLLECTIONS, type UserDataCollection } from './user-data-snapshot';

const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink';
const PRIMARY = 'min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv';
const MODES: readonly ImportMode[] = ['merge', 'replace'];

type Import = ReturnType<typeof useImport>;
type Counts = CollectionPreview;

function ModeChoice({
  value,
  onChange,
}: {
  value: ImportMode;
  onChange: (mode: ImportMode) => void;
}) {
  const { t } = useT();
  const name = useId();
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
            onChange={() => {
              onChange(mode);
            }}
            className="size-[18px]"
          />
          {t(mode === 'merge' ? 'import.mode.merge' : 'import.mode.replace')}
        </label>
      ))}
      {value === 'replace' ? (
        <p className="text-sm font-bold">{t('import.replaceWarning')}</p>
      ) : null}
    </fieldset>
  );
}

/** One collection of the preview; removals show whenever there are some (merge or replace). */
function PreviewRow({ collection, counts }: { collection: UserDataCollection; counts: Counts }) {
  const { t } = useT();
  const key = counts.removed > 0 ? 'import.preview.rowRemoved' : 'import.preview.row';
  return <li>{t(key, { collection: t(COLLECTION_LABELS[collection]), ...counts })}</li>;
}

function Preview({ preview, flow }: { readonly preview: ImportPreview; readonly flow: Import }) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2 border-2 border-frame p-4">
      <h3 className="font-display text-[19px] font-normal">{t('import.preview')}</h3>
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
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void flow.confirm()} className={PRIMARY}>
          {t('import.confirm')}
        </button>
        <button type="button" onClick={flow.cancel} className={BUTTON}>
          {t('import.cancel')}
        </button>
      </div>
    </div>
  );
}

function Outcome({ flow }: { readonly flow: Import }): ReactElement | null {
  const { t } = useT();
  const { step } = flow;
  if (step.kind === 'refused') {
    return (
      <p role="alert" className="font-bold text-danger">
        {t(step.error.messageKey, importErrorParams(step.error, t))}
      </p>
    );
  }
  if (step.kind === 'preview') {
    return <Preview preview={step.preview} flow={flow} />;
  }
  if (step.kind === 'done') {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="status">{t('import.done')}</p>
        <p className="text-sm text-ink2">{t('import.undoWarning')}</p>
        <button type="button" onClick={() => void flow.undo()} className={BUTTON}>
          {t('import.undo')}
        </button>
      </div>
    );
  }
  return step.kind === 'undone' ? <p role="status">{t('import.undone')}</p> : null;
}

export function ImportSection(props: ImportDeps): ReactElement {
  const { t } = useT();
  const fileId = useId();
  const flow = useImport(props);
  // A new field after each choice, so the same file can be chosen again.
  const [fieldKey, setFieldKey] = useState(0);
  return (
    <div className="flex flex-col gap-3">
      <ModeChoice value={flow.mode} onChange={flow.setMode} />
      <div className="flex flex-col gap-1">
        <label htmlFor={fileId} className="font-bold">
          {t('import.file')}
        </label>
        <input
          key={fieldKey}
          id={fileId}
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            setFieldKey((key) => key + 1);
            if (file !== undefined) {
              void flow.choose(file);
            }
          }}
          className="text-sm"
        />
      </div>
      {flow.step.kind === 'busy' ? <p>{t('import.working')}</p> : null}
      <Outcome flow={flow} />
    </div>
  );
}
