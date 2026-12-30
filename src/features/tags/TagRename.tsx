// Round 29 (S18): the rename in the head of a tag's view, as a folder's head has it: "Rename" under
// the head's line, the line of what the last save or merge did beside it, and under them the
// field. The field's label names the tag; the line under the field says how many repositories
// the new name reaches (the shelf's count), or why the name was refused. A name another tag has
// turns the line into an offer to merge the two, which says what happens to the repositories;
// "Save" then gives way to the offer's button as the primary one. Enter saves; Escape anywhere in
// the form, or Cancel, closes it without closing the page's pane (the key stops at the form). The
// state is use-tag-rename.ts.
import {
  useId,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { UndoOutcome } from '@/features/bulk/UndoStatus';
import { FIELD, PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, EditIcon } from '@/shared/ui/icons';
import { TAG_NAME_MAX } from './tag-normalize';
import type { RenameDone, TagRename } from './use-tag-rename';

export interface TagRenameProps {
  readonly tag: Tag;
  /** How many repositories of the library have the tag. */
  readonly members: number;
  readonly rename: TagRename;
}

export const ACTION =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 border-frame bg-bg px-4 font-bold text-ink';

/** Escape closes the field, and stops there so the details pane stays open. */
function closeOnEscape(close: () => void) {
  return (event: KeyboardEvent<HTMLFormElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };
}

/**
 * What the last save or merge did; a status that is always there, so each change is heard. A newer
 * line of the head (an export or an import of the tag, D66) takes its place while it lasts.
 */
function DoneLine(props: {
  readonly done: RenameDone | null;
  readonly onUndo: TagRename['undo'];
  readonly newer: ReactNode;
}): ReactElement {
  const { t } = useT();
  const { done } = props;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {props.newer !== null ? (
        props.newer
      ) : done === null ? null : done.kind === 'renamed' ? (
        <span className="inline-flex items-center gap-2 font-bold">
          <CheckIcon className="size-4 flex-none" />
          {done.count === 0
            ? t('tags.head.renamedNone')
            : t('tags.head.renamed', { count: done.count })}
        </span>
      ) : (
        <UndoOutcome outcome={done.outcome} onUndo={props.onUndo} />
      )}
    </div>
  );
}

/** The offer to merge into the tag that has the name: the question, what happens, the button. */
function MergeOffer(props: {
  readonly id: string;
  readonly source: Tag;
  readonly target: Tag;
  readonly members: number;
  readonly onMerge: () => void;
}): ReactElement {
  const { t } = useT();
  const whyId = `${props.id}-why`;
  const names = { source: props.source.name, target: props.target.name };
  return (
    <div className="flex flex-col items-start gap-2 border-2 border-frame p-3">
      <p id={props.id} role="alert" className="font-bold">
        {t('errors.tags.mergeSuggested', { name: props.target.name })}
      </p>
      <p id={whyId} className="text-sm text-ink2">
        {props.members === 0
          ? t('tags.head.mergeWhyNone', names)
          : t('tags.head.mergeWhy', { count: props.members, ...names })}
      </p>
      <button type="button" aria-describedby={whyId} onClick={props.onMerge} className={PRIMARY}>
        {t('tags.manager.merge', names)}
      </button>
    </div>
  );
}

/** The line under the field: why the name was refused, the merge offer, or what will change. */
function Below(props: TagRenameProps & { readonly id: string }): ReactElement | null {
  const { t } = useT();
  const { problem } = props.rename;
  if (problem?.kind === 'error') {
    return (
      <p id={props.id} role="alert" className="text-[13.5px] font-bold text-danger">
        {t(problem.key, { max: TAG_NAME_MAX, ...problem.params })}
      </p>
    );
  }
  if (problem?.kind === 'merge') {
    const { source, target } = problem;
    const offer = { id: props.id, source, target, members: props.members };
    return <MergeOffer {...offer} onMerge={props.rename.merge} />;
  }
  return props.members === 0 ? null : (
    <p id={props.id} className="text-sm text-ink2">
      {t('tags.head.renameHint', { count: props.members })}
    </p>
  );
}

function RenameForm(props: TagRenameProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const { tag, rename } = props;
  const { problem } = rename;
  const below = `${id}-below`;
  const described = problem === null && props.members === 0 ? undefined : below;
  return (
    <form
      noValidate
      aria-label={t('tags.manager.rename', { name: tag.name })}
      onSubmit={(event) => {
        event.preventDefault();
        rename.save();
      }}
      onKeyDown={closeOnEscape(rename.close)}
      className="flex basis-full flex-col gap-2"
    >
      <label htmlFor={id} className="text-sm font-bold">
        {t('tags.manager.newName', { name: tag.name })}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          autoFocus
          dir="auto"
          value={rename.name}
          aria-invalid={problem?.kind === 'error'}
          aria-describedby={described}
          onChange={(event) => {
            rename.setName(event.target.value);
          }}
          className={`${FIELD} ${problem?.kind === 'error' ? 'border-danger' : 'border-frame'}`}
        />
        <button type="submit" className={problem?.kind === 'merge' ? SECONDARY : PRIMARY}>
          {t('tags.manager.save')}
        </button>
        <button type="button" onClick={rename.close} className={SECONDARY}>
          {t('tags.manager.cancel')}
        </button>
      </div>
      <Below {...props} id={below} />
    </form>
  );
}

export interface TagRenameActionsProps extends TagRenameProps {
  readonly openerRef: RefObject<HTMLButtonElement | null>;
  /** More buttons after "Rename" ("Export", D66). */
  readonly actions?: ReactNode;
  /** A newer line than the rename's own, shown in its place (D66); null for none. */
  readonly newer?: ReactNode;
  /** What opens under the buttons while the field is closed (the export form, D66). */
  readonly panel?: ReactNode;
  /** Runs as "Rename" is pressed, before the field opens or closes. */
  readonly onToggle?: () => void;
}

/** "Rename" and the line beside it, and the field under them while it is open. */
export function TagRenameActions(props: TagRenameActionsProps): ReactElement {
  const { t } = useT();
  const { rename, openerRef, actions, newer = null, panel = null, onToggle, ...form } = props;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button
        ref={openerRef}
        type="button"
        aria-expanded={rename.open}
        onClick={() => {
          onToggle?.();
          rename.toggle();
        }}
        className={ACTION}
      >
        <EditIcon className="size-4" />
        <span>{t('tags.head.rename')}</span>
      </button>
      {actions}
      <DoneLine done={rename.done} onUndo={rename.undo} newer={newer} />
      {rename.open ? <RenameForm {...form} rename={rename} /> : panel}
    </div>
  );
}
