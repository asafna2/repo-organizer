// T3.09, FR-03: the tags of one repository and a combobox that adds a tag or creates it while
// typing, from the keyboard alone. Typing filters the live tags; ArrowDown and ArrowUp move
// through the options; Enter adds the highlighted option, or, with none highlighted, the typed
// name (an existing tag of that name in any spelling, else a new one); Escape closes an open list
// and keeps the key from closing the details pane. Each tag on the repository is a button that
// removes it. Additions and removals are announced; errors are alerts. Review M3: a removed tag's
// button goes away, so the focus goes to the field first.
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import type { Tag } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { ok, type Result } from '@/shared/result';
import { CloseIcon } from '@/shared/ui/icons';
import type { RepoTagStore } from './repo-tag-store';
import { TagBadge } from './TagBadge';
import { TAG_NAME_MAX } from './tag-normalize';
import { tagOptions, type TagOption } from './tag-picker-options';
import type { TagStore } from './tag-store';

export interface TagPickerProps {
  readonly repoId: number;
  /** The repository's live tags. */
  readonly current: readonly Tag[];
  /** Every live tag. */
  readonly vocabulary: readonly Tag[];
  readonly tagStore: Pick<TagStore, 'ensure'>;
  readonly repoTagStore: Pick<RepoTagStore, 'add' | 'remove'>;
  /** D63, code review LOW-6: an own fork's field says that the tag goes on the fork. */
  readonly ownFork?: boolean;
  /** D63: the original's tags are drawn beside, so no "No tags yet" is said above them. */
  readonly originalTagsShown?: boolean;
}

interface Feedback {
  readonly announcement: string;
  readonly error: MessageKey | null;
}

interface Failure {
  readonly messageKey: MessageKey;
}

const OPTION =
  'flex min-h-11 cursor-pointer items-center px-3 text-sm aria-selected:bg-inv aria-selected:text-inv';

function usePicker(props: TagPickerProps) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [feedback, setFeedback] = useState<Feedback>({ announcement: '', error: null });
  // Writes run one after the other, so a tag entered while the previous one is still being saved
  // is queued, never dropped.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const options = open ? tagOptions(text, props.current, props.vocabulary) : [];

  const run = (write: () => Promise<Result<string, Failure>>, onFailure = () => {}) => {
    const next = queue.current.then(async () => {
      const result = await write();
      setFeedback(
        result.success
          ? { announcement: result.data, error: null }
          : { announcement: '', error: result.error.messageKey },
      );
      if (!result.success) {
        onFailure();
      }
    });
    queue.current = next.catch(() => undefined);
    return next;
  };

  // The field is free at once for the next tag; a refused name comes back into an empty field.
  const choose = (option: TagOption) => {
    setText('');
    setOpen(false);
    setActive(-1);
    const typed = option.kind === 'create' ? option.name : '';
    return run(
      async () => {
        const tag =
          option.kind === 'tag' ? ok(option.tag) : await props.tagStore.ensure(option.name);
        if (!tag.success) {
          return tag;
        }
        const added = await props.repoTagStore.add(props.repoId, tag.data.id);
        return added.success ? ok(t('tags.picker.added', { name: tag.data.name })) : added;
      },
      () => {
        setText((current) => (current === '' ? typed : current));
      },
    );
  };

  const remove = (tag: Tag) =>
    run(async () => {
      const removed = await props.repoTagStore.remove(props.repoId, tag.id);
      return removed.success ? ok(t('tags.picker.removed', { name: tag.name })) : removed;
    });

  return { text, setText, open, setOpen, active, setActive, feedback, options, choose, remove };
}

type Picker = ReturnType<typeof usePicker>;

function onPickerKey(event: KeyboardEvent<HTMLInputElement>, picker: Picker): void {
  const { options, active } = picker;
  const count = options.length;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const first = step > 0 ? 0 : count - 1;
    picker.setOpen(true);
    picker.setActive(count === 0 ? 0 : active < 0 ? first : (active + step + count) % count);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const chosen = options[active];
    if (chosen !== undefined) {
      void picker.choose(chosen);
    } else if (picker.text !== '') {
      void picker.choose({ kind: 'create', name: picker.text });
    }
  } else if (event.key === 'Escape' && picker.open && options.length > 0) {
    event.preventDefault();
    event.stopPropagation();
    picker.setOpen(false);
    picker.setActive(-1);
  }
}

interface CurrentTagsProps {
  readonly tags: readonly Tag[];
  readonly onRemove: (tag: Tag) => void;
  readonly originalTagsShown: boolean;
}

function CurrentTags({ tags, onRemove, originalTagsShown }: CurrentTagsProps) {
  const { t } = useT();
  if (tags.length === 0) {
    return originalTagsShown ? null : <p className="text-sm text-ink2">{t('tags.none')}</p>;
  }
  return (
    <ul className="flex flex-wrap items-center gap-x-2">
      {tags.map((tag) => (
        <li key={tag.id}>
          <button
            type="button"
            aria-label={t('tags.remove', { name: tag.name })}
            onClick={() => {
              onRemove(tag);
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1"
          >
            <TagBadge tag={tag} />
            <CloseIcon className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function OptionList({ picker, listId }: { picker: Picker; listId: string }): ReactElement {
  const { t } = useT();
  return (
    <ul
      id={listId}
      role="listbox"
      aria-label={t('tags.picker.options')}
      className="flex flex-col border-2 border-t-0 border-frame bg-bg"
    >
      {picker.options.map((option, index) => (
        <li
          key={option.kind === 'tag' ? option.tag.id : 'create'}
          id={`${listId}-${String(index)}`}
          role="option"
          aria-selected={index === picker.active}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            void picker.choose(option);
          }}
          className={OPTION}
        >
          {option.kind === 'tag' ? (
            <TagBadge tag={option.tag} />
          ) : (
            t('tags.picker.create', { name: option.name })
          )}
        </li>
      ))}
    </ul>
  );
}

function PickerInput({
  picker,
  id,
  listId,
  expanded,
  field,
}: {
  readonly picker: Picker;
  readonly id: string;
  readonly listId: string;
  readonly expanded: boolean;
  readonly field: RefObject<HTMLInputElement | null>;
}): ReactElement {
  const { t } = useT();
  const activeId = expanded && picker.active >= 0 ? `${listId}-${String(picker.active)}` : '';
  return (
    <input
      ref={field}
      id={id}
      role="combobox"
      dir="auto"
      autoComplete="off"
      aria-expanded={expanded}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={activeId === '' ? undefined : activeId}
      value={picker.text}
      placeholder={t('tags.picker.placeholder')}
      onChange={(event) => {
        picker.setText(event.target.value);
        picker.setOpen(true);
        picker.setActive(-1);
      }}
      onKeyDown={(event) => {
        onPickerKey(event, picker);
      }}
      onBlur={() => {
        picker.setOpen(false);
      }}
      className="min-h-11 border-2 border-frame bg-bg px-3 text-ink"
    />
  );
}

export function TagPicker(props: TagPickerProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const listId = `${id}-options`;
  const picker = usePicker(props);
  const field = useRef<HTMLInputElement>(null);
  const expanded = picker.open && picker.options.length > 0;
  const { error, announcement } = picker.feedback;
  const remove = (tag: Tag): void => {
    field.current?.focus();
    void picker.remove(tag);
  };
  return (
    <div className="flex flex-col gap-2">
      <CurrentTags
        tags={props.current}
        onRemove={remove}
        originalTagsShown={props.originalTagsShown ?? false}
      />
      <div className="flex flex-col">
        <label htmlFor={id} className="sr-only">
          {t(props.ownFork === true ? 'tags.picker.labelFork' : 'tags.picker.label')}
        </label>
        <PickerInput picker={picker} id={id} listId={listId} expanded={expanded} field={field} />
        {expanded ? <OptionList picker={picker} listId={listId} /> : null}
      </div>
      {error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(error, { max: TAG_NAME_MAX })}
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
