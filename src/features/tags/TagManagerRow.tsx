// One tag in the tag manager (T3.09): its sticker and number of repositories, a color select, a
// rename form (a name another live tag holds offers a merge into it) and a delete that needs a
// second, explicit step. Errors are alerts with the store's message. Review M3 and L5: see
// useRowActions.
import { useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import type { TagActionOutcome, TagActions } from '@/features/bulk/tag-actions';
import type { Tag } from '@/shared/db/types';
import type { UndoLabel } from '@/shared/db/undo-types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { Result } from '@/shared/result';
import { EditIcon, TrashIcon } from '@/shared/ui/icons';
import { STICKER_TONES, type StickerTone } from '@/shared/ui/theme/tokens';
import { TagBadge } from './TagBadge';
import { TAG_NAME_MAX } from './tag-normalize';
import type { TagError, TagStore } from './tag-store';

export interface TagRowData {
  readonly tag: Tag;
  readonly count: number;
}

type Problem =
  | { readonly kind: 'error'; readonly key: MessageKey }
  | { readonly kind: 'merge'; readonly source: Tag; readonly target: Tag }
  | null;

interface RowProps {
  readonly row: TagRowData;
  readonly store: TagStore;
  /** T6.06: delete and merge, through the undo log. */
  readonly actions: Pick<TagActions, 'remove' | 'merge'>;
  /**
   * The tag was deleted or merged away: its row goes, so the list takes the focus; the undo entry
   * (null when nothing changed) and what it did go to the status.
   */
  readonly onGone: (entryId: string | null, label: UndoLabel) => void;
}

const TONE_NAMES: Readonly<Record<StickerTone, MessageKey>> = {
  rose: 'tags.manager.color.rose',
  lilac: 'tags.manager.color.lilac',
  mint: 'tags.manager.color.mint',
  butter: 'tags.manager.color.butter',
  orchid: 'tags.manager.color.orchid',
  peach: 'tags.manager.color.peach',
  leaf: 'tags.manager.color.leaf',
  sky: 'tags.manager.color.sky',
};

const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-3 font-bold text-ink';
const ICON_BUTTON =
  'inline-flex size-11 cursor-pointer items-center justify-center border-2 border-frame bg-bg text-ink';

function problemOf(error: TagError): Problem {
  return error.code === 'merge-suggested'
    ? { kind: 'merge', source: error.source, target: error.target }
    : { kind: 'error', key: error.messageKey };
}

function IconButton({
  label,
  onClick,
  buttonRef,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <button type="button" ref={buttonRef} onClick={onClick} className={ICON_BUTTON}>
      {children}
      <span className="sr-only">{label}</span>
    </button>
  );
}

function ColorSelect({
  tag,
  store,
  onProblem,
}: {
  readonly tag: Tag;
  readonly store: TagStore;
  readonly onProblem: (problem: Problem) => void;
}): ReactElement {
  const { t } = useT();
  return (
    <select
      aria-label={t('tags.manager.color', { name: tag.name })}
      value={tag.color ?? ''}
      onChange={(event) => {
        const tone = STICKER_TONES.find((each) => each === event.target.value) ?? null;
        void store.setColor(tag.id, tone).then((result) => {
          onProblem(result.success ? null : problemOf(result.error));
        });
      }}
      className="min-h-11 cursor-pointer border-2 border-frame bg-bg px-2 text-sm text-ink"
    >
      <option value="">{t('tags.manager.color.auto')}</option>
      {STICKER_TONES.map((tone) => (
        <option key={tone} value={tone}>
          {t(TONE_NAMES[tone])}
        </option>
      ))}
    </select>
  );
}

function RenameForm(props: {
  readonly tag: Tag;
  readonly onSubmit: (name: string) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useT();
  const [name, setName] = useState(props.tag.name);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        dir="auto"
        aria-label={t('tags.manager.newName', { name: props.tag.name })}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            props.onSubmit(name);
          } else if (event.key === 'Escape') {
            event.stopPropagation();
            props.onCancel();
          }
        }}
        className="min-h-11 min-w-0 flex-[1_1_200px] border-2 border-frame bg-bg px-3 text-ink"
      />
      <button
        type="button"
        onClick={() => {
          props.onSubmit(name);
        }}
        className={BUTTON}
      >
        {t('tags.manager.save')}
      </button>
      <button type="button" onClick={props.onCancel} className={BUTTON}>
        {t('tags.manager.cancel')}
      </button>
    </div>
  );
}

function ProblemLine({
  problem,
  onMerge,
}: {
  readonly problem: Problem;
  readonly onMerge: (source: Tag, target: Tag) => void;
}) {
  const { t } = useT();
  if (problem === null) {
    return null;
  }
  if (problem.kind === 'error') {
    return (
      <p role="alert" className="text-sm font-bold text-danger">
        {t(problem.key, { max: TAG_NAME_MAX })}
      </p>
    );
  }
  const { source, target } = problem;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm font-bold">
        {t('errors.tags.mergeSuggested', { name: target.name })}
      </p>
      <button
        type="button"
        onClick={() => {
          onMerge(source, target);
        }}
        className={BUTTON}
      >
        {t('tags.manager.merge', { source: source.name, target: target.name })}
      </button>
    </div>
  );
}

type Mode = 'view' | 'rename' | 'delete';

/** The undo entry of a delete or a merge; null when it failed or changed nothing. */
function entryOf(result: Result<TagActionOutcome, TagError>): string | null {
  return result.success ? result.data.entryId : null;
}

function deleteLabel({ tag, count }: TagRowData): UndoLabel {
  return { action: 'deleteTag', count, name: tag.name, target: null };
}

function mergeLabel(source: Tag, target: Tag): UndoLabel {
  return { action: 'mergeTag', count: 0, name: source.name, target: target.name };
}

/**
 * The row's writes. Review M3: the rename form and the delete step go away, so the focus goes to
 * the rename button after a rename or its cancel, to the delete button after a cancelled delete,
 * and to the list heading (`onGone`) once the tag is deleted or merged away. Review L5: a merge
 * that fails shows its error.
 */
interface RowButtons {
  readonly rename: RefObject<HTMLButtonElement | null>;
  readonly remove: RefObject<HTMLButtonElement | null>;
}

function useRowActions(props: RowProps, buttons: RowButtons) {
  const { store, actions, onGone, row } = props;
  const { tag } = row;
  const [mode, setMode] = useState<Mode>('view');
  const [problem, setProblem] = useState<Problem>(null);
  const renameButton = buttons.rename;
  const deleteButton = buttons.remove;
  const back = (to: RefObject<HTMLButtonElement | null>) => (): void => {
    setMode('view');
    to.current?.focus();
  };
  const settle = (result: Result<unknown, TagError>, onSuccess: () => void): void => {
    setProblem(result.success ? null : problemOf(result.error));
    if (result.success) {
      onSuccess();
    }
  };
  const rename = (name: string): void => {
    void store.rename(tag.id, name).then((result) => {
      settle(result, back(renameButton));
    });
  };
  const remove = (): void => {
    void actions.remove(tag.id).then((result) => {
      settle(result, () => onGone(entryOf(result), deleteLabel(row)));
    });
  };
  const merge = (source: Tag, target: Tag): void => {
    void actions.merge(source.id, target.id).then((result) => {
      settle(result, () => onGone(entryOf(result), mergeLabel(source, target)));
    });
  };
  const cancelRename = back(renameButton);
  const cancelDelete = back(deleteButton);
  return {
    mode,
    setMode,
    problem,
    setProblem,
    rename,
    remove,
    merge,
    cancelRename,
    cancelDelete,
  };
}

export function TagManagerRow(props: RowProps): ReactElement {
  const { t } = useT();
  const { tag, count } = props.row;
  const renameButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const actions = useRowActions(props, { rename: renameButton, remove: deleteButton });
  return (
    <li className="flex flex-col gap-2 border-b border-line py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <TagBadge tag={tag} />
        <span className="text-sm text-ink2">{t('tags.manager.count', { count })}</span>
        <span className="ms-auto flex flex-wrap items-center gap-2">
          <ColorSelect tag={tag} store={props.store} onProblem={actions.setProblem} />
          <IconButton
            label={t('tags.manager.rename', { name: tag.name })}
            buttonRef={renameButton}
            onClick={() => {
              actions.setMode('rename');
            }}
          >
            <EditIcon />
          </IconButton>
          <IconButton
            label={t('tags.manager.delete', { name: tag.name })}
            buttonRef={deleteButton}
            onClick={() => {
              actions.setMode('delete');
            }}
          >
            <TrashIcon />
          </IconButton>
        </span>
      </div>
      {actions.mode === 'rename' ? (
        <RenameForm tag={tag} onSubmit={actions.rename} onCancel={actions.cancelRename} />
      ) : null}
      {actions.mode === 'delete' ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={actions.remove} className={`${BUTTON} text-danger`}>
            {t('tags.manager.confirmDelete', { name: tag.name })}
          </button>
          <button type="button" onClick={actions.cancelDelete} className={BUTTON}>
            {t('tags.manager.cancel')}
          </button>
        </div>
      ) : null}
      <ProblemLine problem={actions.problem} onMerge={actions.merge} />
    </li>
  );
}
