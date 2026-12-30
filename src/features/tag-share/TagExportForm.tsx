// D66 (the canvas "Export and import of a tag", ExportOpen): the form "Export" opens in the head
// of a tag's view, under its buttons, as the rename field opens. It says which repositories the
// file gets (GitHub's word, use-tag-export.ts), lets the person leave the notes or the links out,
// and puts each private repository in a box of its own: it stays out, with how to make it public
// on GitHub (a link to its settings when the person owns it) and "Check again". A repository GitHub
// did not find, and a note or a link that leads to one not confirmed public, are said too, and the
// notes and the links that go in can be read before the download (ExportReview.tsx). A tag whose
// name names such a repository makes no file. Escape or Cancel closes the form; "Download the
// file" checks again and saves it, and the head says what it held; when the check gave another
// list, the form shows it and says so instead.
import type { KeyboardEvent, ReactElement } from 'react';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { DownloadIcon, ExternalIcon, LockIcon } from '@/shared/ui/icons';
import { ExportReview } from './ExportReview';
import { FailureLine, NameList } from './share-parts';
import type { ExportCandidate, TagExportPlan } from './tag-export-plan';
import { useTagExport, type ExportSaved, type TagExportDeps } from './use-tag-export';

export interface TagExportFormProps {
  readonly tag: Tag;
  readonly members: readonly RepoView[];
  readonly views: readonly RepoView[];
  readonly onSaved: (saved: ExportSaved) => void;
  readonly onClose: () => void;
  readonly deps?: TagExportDeps;
}

type Exporter = ReturnType<typeof useTagExport>;

const LINK_BUTTON =
  'inline-flex min-h-11 items-center gap-2 border-2 border-frame bg-bg px-4 font-bold text-ink';

function settingsUrl(fullName: string): string {
  return `https://github.com/${fullName}/settings`;
}

function SettingsLink(props: { readonly repo: ExportCandidate; readonly label: string }) {
  return (
    <a
      href={settingsUrl(props.repo.fullName)}
      target="_blank"
      rel="noreferrer"
      className={LINK_BUTTON}
    >
      <ExternalIcon className="size-4" />
      {props.label}
    </a>
  );
}

function PrivateHow(props: { readonly privates: readonly ExportCandidate[] }): ReactElement {
  const { t } = useT();
  const [only] = props.privates;
  if (props.privates.length === 1 && only !== undefined) {
    return (
      <>
        <p className="text-sm">{t('tagShare.export.privateOne', { name: only.fullName })}</p>
        {only.owned ? <SettingsLink repo={only} label={t('tagShare.export.openSettings')} /> : null}
      </>
    );
  }
  return (
    <>
      <p className="text-sm">{t('tagShare.export.privateMany')}</p>
      <ul className="flex flex-col gap-1.5 text-sm">
        {props.privates.map((repo) => (
          <li key={repo.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <bdi className="font-bold">{repo.fullName}</bdi>
            {repo.owned ? (
              <SettingsLink
                repo={repo}
                label={t('tagShare.export.openSettingsOf', { name: repo.fullName })}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

/** What else stays out: the private repositories' own data, and notes and links naming one. */
function HeldLines(props: { readonly plan: TagExportPlan }): ReactElement | null {
  const { t } = useT();
  const { plan } = props;
  const withData = plan.private.filter((repo) => repo.note !== null || repo.links.length > 0);
  const lines = [
    withData.length > 0 ? t('tagShare.export.privateData', { count: withData.length }) : null,
    plan.heldLinks > 0 ? t('tagShare.export.heldLinks', { count: plan.heldLinks }) : null,
    plan.heldNotes > 0 ? t('tagShare.export.heldNotes', { count: plan.heldNotes }) : null,
  ].filter((line) => line !== null);
  return lines.length === 0 ? null : <p className="text-sm text-ink2">{lines.join(' ')}</p>;
}

function PrivateBox(props: {
  readonly plan: TagExportPlan;
  readonly onRecheck: () => void;
  readonly busy: boolean;
}) {
  const { t } = useT();
  const count = props.plan.private.length;
  return (
    <div className="flex flex-col items-start gap-2 border-2 border-frame p-3">
      <p className="inline-flex items-center gap-2 font-bold">
        <LockIcon className="size-4 flex-none" />
        {t('tagShare.export.privateOut', { count })}
      </p>
      <PrivateHow privates={props.plan.private} />
      <button
        type="button"
        disabled={props.busy}
        onClick={props.onRecheck}
        className={`${SECONDARY} disabled:cursor-default disabled:opacity-60`}
      >
        {t('tagShare.export.checkAgain')}
      </button>
      <HeldLines plan={props.plan} />
    </div>
  );
}

function Choices(props: { readonly exporter: Exporter; readonly plan: TagExportPlan }) {
  const { t } = useT();
  const { choice, setChoice, phase } = props.exporter;
  const boxes = [
    { key: 'notes', label: t('tagShare.export.notes'), count: props.plan.notes },
    { key: 'links', label: t('tagShare.export.links'), count: props.plan.links },
  ] as const;
  return (
    <fieldset disabled={phase.kind !== 'ready'} className="flex flex-wrap gap-x-6 gap-y-2">
      <legend className="sr-only">{t('tagShare.export.what')}</legend>
      {boxes.map((box) => (
        <label
          key={box.key}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-bold"
        >
          <input
            type="checkbox"
            checked={choice[box.key]}
            onChange={(event) => {
              setChoice({ ...choice, [box.key]: event.target.checked });
            }}
            className="size-5"
          />
          {box.label}
          <span className="font-normal text-ink2">
            {t('tagShare.count.of', { count: box.count })}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Why no file can be made yet: GitHub's answer changed, or the tag's name names a held repository. */
function Stops(props: { readonly exporter: Exporter; readonly plan: TagExportPlan }) {
  const { t } = useT();
  const { phase } = props.exporter;
  const changed = phase.kind === 'ready' && phase.changed === true;
  return (
    <>
      {changed ? (
        <p role="alert" className="font-bold">
          {t('tagShare.export.changed')}
        </p>
      ) : null}
      {props.plan.tagNameHeld ? (
        <p role="alert" className="font-bold">
          {t('tagShare.export.tagNameHeld')}
        </p>
      ) : null}
    </>
  );
}

function Ready(props: { readonly exporter: Exporter; readonly plan: TagExportPlan }): ReactElement {
  const { t } = useT();
  const { plan } = props;
  const names = plan.shared.map((repo) => repo.fullName);
  const missing = plan.missing.map((repo) => repo.fullName);
  return (
    <>
      <Stops {...props} />
      {names.length === 0 ? (
        <p className="font-bold">{t('tagShare.export.none')}</p>
      ) : (
        <>
          <p className="max-w-[72ch] text-sm">
            {t('tagShare.export.gets', { count: names.length })} <NameList names={names} />{' '}
            {t('tagShare.export.whoGets')}
          </p>
          <Choices {...props} />
          <ExportReview plan={plan} choice={props.exporter.choice} />
        </>
      )}
      {plan.private.length > 0 ? (
        <PrivateBox
          plan={plan}
          onRecheck={props.exporter.recheck}
          busy={props.exporter.phase.kind !== 'ready'}
        />
      ) : (
        <HeldLines plan={plan} />
      )}
      {missing.length > 0 ? (
        <p className="text-sm text-ink2">
          {t('tagShare.export.missing', { count: missing.length, names: missing.join(', ') })}
        </p>
      ) : null}
    </>
  );
}

function Body(props: { readonly exporter: Exporter }): ReactElement {
  const { t } = useT();
  const { phase } = props.exporter;
  if (phase.kind === 'checking') {
    return <p className="text-sm text-ink2">{t('tagShare.export.checking')}</p>;
  }
  if (phase.kind === 'failed') {
    const lead =
      phase.failure.messageKey === 'tagShare.export.tooLarge' ? null : t('tagShare.export.failed');
    return <FailureLine lead={lead} failure={phase.failure} />;
  }
  return <Ready exporter={props.exporter} plan={phase.plan} />;
}

/** What the status says as the check goes: checking, then how many go in and stay out. */
function announcement(t: ReturnType<typeof useT>['t'], phase: Exporter['phase']): string {
  if (phase.kind === 'checking') {
    return t('tagShare.export.checking');
  }
  if (phase.kind !== 'ready') {
    return '';
  }
  const gets = t('tagShare.export.gets', { count: phase.plan.shared.length });
  const count = phase.plan.private.length;
  return count === 0 ? gets : `${gets} ${t('tagShare.export.privateOut', { count })}`;
}

function Buttons(props: { readonly exporter: Exporter; readonly onClose: () => void }) {
  const { t } = useT();
  const { phase } = props.exporter;
  const empty =
    phase.kind === 'ready' && (phase.plan.shared.length === 0 || phase.plan.tagNameHeld);
  return (
    <div className="flex flex-wrap gap-2">
      {phase.kind === 'failed' ? (
        <button type="button" onClick={props.exporter.recheck} className={PRIMARY}>
          {t('tagShare.export.tryAgain')}
        </button>
      ) : (
        <button
          type="submit"
          disabled={phase.kind !== 'ready' || empty}
          className={`${PRIMARY} inline-flex items-center gap-2 disabled:cursor-default disabled:opacity-60`}
        >
          <DownloadIcon className="size-4" />
          {t('tagShare.export.download')}
        </button>
      )}
      <button type="button" onClick={props.onClose} className={SECONDARY}>
        {t('tagShare.export.cancel')}
      </button>
    </div>
  );
}

export function TagExportForm(props: TagExportFormProps): ReactElement {
  const { t } = useT();
  const { tag, members, views, onSaved, onClose } = props;
  const exporter = useTagExport({ tag, members, views, onSaved }, props.deps);
  const name = { name: tag.name };
  return (
    <form
      noValidate
      aria-label={t('tagShare.export.form', name)}
      aria-busy={exporter.phase.kind === 'checking' || exporter.phase.kind === 'saving'}
      onSubmit={(event) => {
        event.preventDefault();
        void exporter.save();
      }}
      onKeyDown={(event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      className="flex basis-full flex-col items-start gap-3 border-2 border-frame p-4"
    >
      <p className="text-lg font-bold">{t('tagShare.export.title', name)}</p>
      <p role="status" className="sr-only">
        {announcement(t, exporter.phase)}
      </p>
      <Body exporter={exporter} />
      <Buttons exporter={exporter} onClose={onClose} />
    </form>
  );
}
