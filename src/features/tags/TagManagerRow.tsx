// One tag in the tag manager (T3.09): its sticker and number of repositories, a color select, a
// rename form (a name another live tag holds offers a merge into it) and a delete that needs a
// second, explicit step. Errors are alerts with the store's message.
import { useState, type ReactElement, type ReactNode } from 'react';
import type { Tag } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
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

function IconButton(props: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <button type="button" onClick={props.onClick} className={ICON_BUTTON}>
      {props.children}
      <span className="sr-only">{props.label}</span>
    </button>
  );
}

function ColorSelect({
  tag,
  store,
  onProblem,
}: RowProps['row'] & {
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

function ProblemLine({ problem, store }: { readonly problem: Problem; readonly store: TagStore }) {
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
        onClick={() => void store.merge(source.id, target.id)}
        className={BUTTON}
      >
        {t('tags.manager.merge', { source: source.name, target: target.name })}
      </button>
    </div>
  );
}

function useRowActions(store: TagStore, tag: Tag) {
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
  const [problem, setProblem] = useState<Problem>(null);
  const rename = (name: string): void => {
    void store.rename(tag.id, name).then((result) => {
      setProblem(result.success ? null : problemOf(result.error));
      if (result.success) {
        setMode('view');
      }
    });
  };
  const remove = (): void => {
    void store.remove(tag.id).then((result) => {
      setProblem(result.success ? null : problemOf(result.error));
    });
  };
  return { mode, setMode, problem, setProblem, rename, remove };
}

export function TagManagerRow({ row, store }: RowProps): ReactElement {
  const { t } = useT();
  const { tag, count } = row;
  const actions = useRowActions(store, tag);
  const view = () => {
    actions.setMode('view');
  };
  return (
    <li className="flex flex-col gap-2 border-b border-line py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <TagBadge tag={tag} />
        <span className="text-sm text-ink2">{t('tags.manager.count', { count })}</span>
        <span className="ms-auto flex flex-wrap items-center gap-2">
          <ColorSelect tag={tag} count={count} store={store} onProblem={actions.setProblem} />
          <IconButton
            label={t('tags.manager.rename', { name: tag.name })}
            onClick={() => {
              actions.setMode('rename');
            }}
          >
            <EditIcon />
          </IconButton>
          <IconButton
            label={t('tags.manager.delete', { name: tag.name })}
            onClick={() => {
              actions.setMode('delete');
            }}
          >
            <TrashIcon />
          </IconButton>
        </span>
      </div>
      {actions.mode === 'rename' ? (
        <RenameForm tag={tag} onSubmit={actions.rename} onCancel={view} />
      ) : null}
      {actions.mode === 'delete' ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={actions.remove} className={`${BUTTON} text-danger`}>
            {t('tags.manager.confirmDelete', { name: tag.name })}
          </button>
          <button type="button" onClick={view} className={BUTTON}>
            {t('tags.manager.cancel')}
          </button>
        </div>
      ) : null}
      <ProblemLine problem={actions.problem} store={store} />
    </li>
  );
}
