// The tag picker of the bulk bar (T6.08): add a tag by name (an existing tag in any spelling, or a
// new one, which the preview announces) or remove one of the tags the selection has. Either way
// it hands a plan to the preview; a refused name is an alert here.
import { useId, useState, type ReactElement } from 'react';
import { FIELD, PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import { TAG_NAME_MAX } from '@/features/tags/tag-normalize';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { usePlanner } from './bulk-services';
import type { BulkAction, BulkPlan } from './bulk-types';

export interface PickerProps {
  /** The selected repositories, in the order of the list. */
  readonly targets: readonly RepoView[];
  readonly onPlanned: (plan: BulkPlan) => void;
  readonly onClose: () => void;
}

const LEGEND = 'mb-1.5 font-bold';
const LABEL = 'text-[12.5px] font-bold text-ink2';

/** Plans an action and hands it on, or keeps the reason it was refused. */
export function usePickerPlan(props: PickerProps) {
  const { t } = useT();
  const plan = usePlanner(props.targets);
  const [error, setError] = useState<string | null>(null);
  const go = (action: BulkAction): void => {
    const planned = plan(action);
    if (planned.success) {
      props.onPlanned(planned.data);
    } else {
      setError(t(planned.error.messageKey, { max: planned.error.max ?? TAG_NAME_MAX }));
    }
  };
  return { error, go };
}

/** The live tags of the selection, each once, by name. */
function tagsOf(targets: readonly RepoView[]): readonly Tag[] {
  const byId = new Map(targets.flatMap((view) => view.tags.map((tag) => [tag.id, tag] as const)));
  return [...byId.values()].toSorted((a, b) => a.normalized.localeCompare(b.normalized));
}

function RemoveTag(props: {
  readonly tags: readonly Tag[];
  readonly onRemove: (id: string) => void;
}) {
  const { t } = useT();
  const id = useId();
  const [first] = props.tags;
  const [chosen, setChosen] = useState(first?.id ?? '');
  if (first === undefined) {
    return <p className="text-sm text-ink2">{t('bulk.tag.none')}</p>;
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onRemove(chosen);
      }}
    >
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className={LEGEND}>{t('bulk.tag.remove')}</legend>
        <span className="flex flex-[1_1_160px] flex-col gap-1">
          <label htmlFor={id} className={LABEL}>
            {t('bulk.tag.pick')}
          </label>
          <select
            id={id}
            value={chosen}
            onChange={(event) => {
              setChosen(event.target.value);
            }}
            className={`${FIELD} border-frame`}
          >
            {props.tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </span>
        <button type="submit" className={SECONDARY}>
          {t('bulk.tag.removePreview')}
        </button>
      </fieldset>
    </form>
  );
}

function AddTag(props: { readonly onAdd: (name: string) => void }): ReactElement {
  const { t } = useT();
  const id = useId();
  const [name, setName] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onAdd(name);
      }}
    >
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className={LEGEND}>{t('bulk.tag.add')}</legend>
        <span className="flex flex-[1_1_160px] flex-col gap-1">
          <label htmlFor={id} className={LABEL}>
            {t('bulk.tag.name')}
          </label>
          <input
            id={id}
            type="text"
            dir="auto"
            maxLength={TAG_NAME_MAX * 2}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            className={`${FIELD} border-frame`}
          />
        </span>
        <button type="submit" className={PRIMARY}>
          {t('bulk.tag.addPreview')}
        </button>
      </fieldset>
    </form>
  );
}

export function BulkTagDialog(props: PickerProps): ReactElement {
  const { t } = useT();
  const { error, go } = usePickerPlan(props);
  return (
    <Dialog title={t('bulk.tag.title', { count: props.targets.length })} onClose={props.onClose}>
      <AddTag onAdd={(name) => go({ kind: 'addTag', tag: { name } })} />
      <RemoveTag
        tags={tagsOf(props.targets)}
        onRemove={(tagId) => go({ kind: 'removeTag', tagId })}
      />
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <button type="button" onClick={props.onClose} className={`${SECONDARY} self-end`}>
        {t('bulk.cancel')}
      </button>
    </Dialog>
  );
}
