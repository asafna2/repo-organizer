// D66 (the canvas "Export and import of a tag", ImportButton and ImportPreview): "Import a tag"
// opens the browser's file picker; the panel under it then says it is reading and checking, why a
// file cannot be imported, or what the import will do: the file and when it was made, each
// repository as "New" or "In your library" with what happens to it, the ones GitHub did not find,
// and the tag's name in a field (a name the person already has joins that tag). Enter or "Import"
// imports; Escape or Cancel closes the panel and changes nothing, except while the import writes.
// A live region that is always there says what the panel does (reading, the preview, importing).
import { useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { FIELD, PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import { TAG_NAME_MAX } from '@/features/tags/tag-normalize';
import { useT } from '@/shared/i18n/use-t';
import { FailureLine } from './share-parts';
import type { ImportItem } from './tag-import-plan';
import { TAG_FILE_LIMITS } from './tag-file-schema';
import type { ImportFailure, ImportPreview, TagImporter } from './use-tag-import';

type Translate = ReturnType<typeof useT>['t'];

/** "Import a tag" and the hidden file field it opens. */
export function TagImportButton(props: {
  readonly importer: TagImporter;
  readonly className: string;
  readonly icon: ReactNode;
}): ReactElement {
  const { t } = useT();
  const { importer, className, icon } = props;
  const { attachButton, phase, choose } = importer;
  const input = useRef<HTMLInputElement>(null);
  const [key, setKey] = useState(0);
  return (
    <>
      <button
        ref={attachButton}
        type="button"
        disabled={phase.kind === 'importing'}
        className={`${className} disabled:cursor-default disabled:opacity-60`}
        onClick={() => {
          input.current?.click();
        }}
      >
        {icon}
        {t('tagShare.import.button')}
      </button>
      <input
        key={key}
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label={t('tagShare.import.choose')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          setKey(key + 1);
          if (file !== undefined) {
            void choose(file);
          }
        }}
      />
    </>
  );
}

function rowText(t: Translate, item: ImportItem): string {
  const note = item.notePlan.step === 'add';
  const count = item.linkPlan.add.length;
  const links = { links: t('tagShare.count.links', { count }) };
  const kind = item.fresh ? 'saved' : 'tag';
  const tail = note ? (count > 0 ? 'NoteLinks' : 'Note') : count > 0 ? 'Links' : '';
  const main = t(`tagShare.import.row.${kind}${tail}` as 'tagShare.import.row.saved', links);
  const extra =
    item.notePlan.step === 'under'
      ? t('tagShare.import.row.under')
      : item.notePlan.step === 'too-long'
        ? t('tagShare.import.row.tooLong')
        : null;
  return extra === null ? main : `${main}. ${extra}`;
}

function Row(props: { readonly item: ImportItem }): ReactElement {
  const { t } = useT();
  const { item } = props;
  const pill = item.fresh
    ? 'bg-inv px-2 py-0.5 text-xs font-bold text-inv'
    : 'border border-frame px-2 py-0.5 text-xs font-bold';
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <bdi className="font-bold">{item.repo.fullName}</bdi>
      <span className={pill}>
        {t(item.fresh ? 'tagShare.import.new' : 'tagShare.import.inLibrary')}
      </span>
      <span className="text-sm text-ink2">{rowText(t, item)}</span>
    </li>
  );
}

function fromLine(t: Translate, locale: string, preview: ImportPreview): string {
  const { file } = preview;
  const notes = file.repos.filter((repo) => (repo.note ?? '').trim() !== '').length;
  const links = file.repos.reduce((sum, repo) => sum + (repo.links?.length ?? 0), 0);
  return t('tagShare.import.from', {
    file: preview.fileName,
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
      new Date(file.exportedAt),
    ),
    repos: t('tagShare.count.repos', { count: file.repos.length }),
    notes: t('tagShare.count.notes', { count: notes }),
    links: t('tagShare.count.links', { count: links }),
  });
}

function NameField(props: { readonly importer: TagImporter }): ReactElement {
  const { t } = useT();
  const id = useId();
  const { importer } = props;
  const issue = importer.nameIssue;
  const below =
    issue === null
      ? importer.joins === null
        ? t('tagShare.import.nameHint')
        : t('tagShare.import.nameJoins', { name: importer.joins.name })
      : t(issue === 'empty' ? 'errors.tags.empty' : 'errors.tags.tooLong', { max: TAG_NAME_MAX });
  return (
    <div className="flex w-full max-w-md flex-col gap-1">
      <label htmlFor={id} className="text-sm font-bold">
        {t('tagShare.import.name')}
      </label>
      <input
        id={id}
        dir="auto"
        value={importer.name}
        aria-invalid={issue !== null}
        aria-describedby={`${id}-below`}
        onChange={(event) => {
          importer.setName(event.target.value);
        }}
        className={`${FIELD} ${issue === null ? 'border-frame' : 'border-danger'}`}
      />
      <p
        id={`${id}-below`}
        className={issue === null ? 'text-sm text-ink2' : 'text-sm font-bold text-danger'}
      >
        {below}
      </p>
    </div>
  );
}

function PreviewButtons(props: { readonly importer: TagImporter; readonly disabled: boolean }) {
  const { t } = useT();
  const { importer } = props;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        disabled={props.disabled || importer.nameIssue !== null}
        className={`${PRIMARY} disabled:cursor-default disabled:opacity-60`}
      >
        {t('tagShare.import.go')}
      </button>
      <button
        type="button"
        disabled={importer.phase.kind === 'importing'}
        onClick={importer.cancel}
        className={`${SECONDARY} disabled:cursor-default disabled:opacity-60`}
      >
        {t('tagShare.import.cancel')}
      </button>
    </div>
  );
}

function Preview(props: { readonly importer: TagImporter; readonly preview: ImportPreview }) {
  const { t, locale } = useT();
  const titleId = useId();
  const { importer, preview } = props;
  const { items, missing } = preview.plan;
  const busy = importer.phase.kind === 'importing';
  return (
    <form
      noValidate
      aria-labelledby={titleId}
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        void importer.confirm();
      }}
      className="flex flex-col items-start gap-3"
    >
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="text-lg font-bold">
          {t('tagShare.import.title', { name: preview.file.tag.name })}
        </h3>
        <p className="max-w-[72ch] text-sm text-ink2">{fromLine(t, locale, preview)}</p>
      </div>
      {items.length === 0 ? (
        <p className="font-bold">{t('tagShare.import.none')}</p>
      ) : (
        <ul
          aria-label={t('tagShare.import.list')}
          className="flex w-full flex-col divide-y divide-frame"
        >
          {items.map((item) => (
            <Row key={item.repo.id} item={item} />
          ))}
        </ul>
      )}
      {missing.length > 0 ? (
        <p className="max-w-[72ch] text-sm text-ink2">
          {t('tagShare.import.missing', { count: missing.length, names: missing.join(', ') })}
        </p>
      ) : null}
      {items.length === 0 ? null : <NameField importer={importer} />}
      <PreviewButtons importer={importer} disabled={busy || items.length === 0} />
    </form>
  );
}

function failureLine(t: Translate, failure: ImportFailure): ReactElement {
  if (failure.kind === 'file') {
    const max = TAG_FILE_LIMITS.bytes / (1024 * 1024);
    return (
      <FailureLine
        lead={null}
        failure={{ messageKey: `tagShare.import.error.${failure.issue}`, params: { max } }}
      />
    );
  }
  const lead = failure.kind === 'github' ? t('tagShare.import.failed') : null;
  return <FailureLine lead={lead} failure={failure.failure} />;
}

function Body(props: { readonly importer: TagImporter }): ReactElement | null {
  const { t } = useT();
  const { importer } = props;
  const { phase } = importer;
  if (phase.kind === 'preview' || phase.kind === 'importing') {
    return <Preview importer={importer} preview={phase} />;
  }
  return (
    <div className="flex flex-col items-start gap-3">
      {phase.kind === 'reading' ? (
        <p className="text-sm text-ink2">{t('tagShare.import.reading')}</p>
      ) : phase.kind === 'failed' ? (
        failureLine(t, phase.failure)
      ) : null}
      <button type="button" onClick={importer.cancel} className={SECONDARY}>
        {t('tagShare.import.cancel')}
      </button>
    </div>
  );
}

/** What the live region says about the panel. */
function announcement(t: Translate, importer: TagImporter): string {
  const { phase } = importer;
  if (phase.kind === 'reading') {
    return t('tagShare.import.reading');
  }
  if (phase.kind === 'preview') {
    return t('tagShare.import.title', { name: phase.file.tag.name });
  }
  return phase.kind === 'importing' ? t('tagShare.import.importing') : '';
}

/** The panel of "Import a tag", under the button; only its live region while no file was chosen. */
export function TagImportPanel(props: { readonly importer: TagImporter }): ReactElement {
  const { t } = useT();
  const { importer } = props;
  const { phase } = importer;
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announcement(t, importer)}
      </p>
      {phase.kind === 'idle' ? null : (
        <div
          onKeyDown={(event) => {
            if (event.key === 'Escape' && phase.kind !== 'importing') {
              event.preventDefault();
              event.stopPropagation();
              importer.cancel();
            }
          }}
          className="flex flex-col items-start gap-3 border-2 border-frame p-4"
        >
          <Body importer={importer} />
        </div>
      )}
    </>
  );
}
