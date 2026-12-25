// D64 (S01): the new look's filter bar: the language as a chip, "Filters" opening today's filters
// in a panel (the bridge), the sort, cards or list, and "Save a repo", which opens today's form in
// a dialog. While the details are open the bar is compact, on one line as the design draws it:
// the language, "Select" (round 25) and "Save a repo" keep only their icons, and the sort only
// its order; their names stay for assistive tech. The form stays mounted while the
// dialog is closed, so a name typed is kept and the dialog opens on its field. A save opens the
// repository's details behind the dialog without the focus (D58, code review M2: the next name
// may be on its way); "Show it" closes the dialog and gives them the focus.
import { useId, useRef, useState, type ReactElement } from 'react';
import type { BulkSelection } from '@/features/bulk/use-bulk-selection';
import { FilterBar, withSelected, type FilterBarProps } from '@/features/dashboard-ui/FilterBar';
import { SortMenu } from '@/features/dashboard-ui/SortMenu';
import { ViewModeToggle } from '@/features/dashboard-ui/ViewModeToggle';
import { AddRepoByName, type AddRepoByNameProps } from '@/features/saved/AddRepoByName';
import type { RepoQuery } from '@/features/search/query-state';
import type { ListMode } from '@/features/settings/settings-schema';
import { useT } from '@/shared/i18n/use-t';
import { ChevronIcon } from '@/shared/ui/icons';
import { Icon } from './icons';

export interface NewFilterBarProps extends FilterBarProps {
  readonly query: RepoQuery;
  readonly onSortChange: (sort: RepoQuery['sort']) => void;
  readonly listMode: ListMode;
  readonly onListModeChange: (mode: ListMode) => void;
  readonly add: AddRepoByNameProps;
  /** The details are open beside the grid. */
  readonly compact: boolean;
  /** The bulk selection's mode, offered while the list shows anything (null: not offered). */
  readonly bulk: BulkSelection | null;
}

/**
 * Selection mode, pressed while it is on (today's "Select", BulkArea.tsx). Beside the details it
 * is offered only while it is on, so the mode can always be left; then it keeps only its icon.
 */
/** "Select"; beside the details only its check icon on a filled disc, named and titled (round 25). */
function SelectChip(props: { readonly bulk: BulkSelection | null; readonly compact: boolean }) {
  const { bulk, compact } = props;
  const { t } = useT();
  if (bulk === null) {
    return null;
  }
  return (
    <button
      type="button"
      data-bulk-mode=""
      aria-pressed={bulk.selecting}
      title={compact ? t('bulk.mode') : undefined}
      onClick={bulk.toggleSelecting}
      className={compact ? 'rn-chip rn-chip-icon' : 'rn-chip rn-chip-ghost'}
    >
      <Icon name="check" size={16} />
      <span className={compact ? 'sr-only' : undefined}>{t('bulk.mode')}</span>
    </button>
  );
}

function LanguageChip(props: NewFilterBarProps): ReactElement {
  const { filters, languages, onChange, compact } = props;
  const { t } = useT();
  const id = useId();
  const chosen = filters.languages[0];
  const offered = withSelected(languages, chosen);
  // Beside the details the chip keeps only its globe, marked while a language is chosen.
  const shape = compact ? `rn-chip-icon${chosen === undefined ? '' : ' rn-chip-on'}` : '';
  return (
    <label htmlFor={id} className={`rn-chip rn-chip-field ${shape}`.trim()}>
      <Icon name="globe" size={16} />
      <span className="sr-only">{t('filters.language')}</span>
      {compact ? null : <span aria-hidden="true">{t('look.bar.language')}</span>}
      <select
        id={id}
        className="rn-select"
        value={chosen ?? ''}
        onChange={(event) => {
          const language = event.target.value;
          onChange({ ...filters, languages: language === '' ? [] : [language] });
        }}
      >
        <option value="">{t('filters.language.any')}</option>
        {offered.map(({ language, count }) => (
          <option key={language} value={language}>
            {t('filters.language.option', { language, count })}
          </option>
        ))}
      </select>
      {compact ? null : <ChevronIcon className="rn-select-chev" />}
    </label>
  );
}

/** "Save a repo": today's form by name or link, in a modal dialog. */
function AddRepoDialog(props: { readonly add: AddRepoByNameProps; readonly compact: boolean }) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = (): void => {
    dialog.current?.close();
  };
  const onShow: AddRepoByNameProps['onShow'] = (repoId, notice, focus) => {
    if (focus) {
      close();
    }
    props.add.onShow(repoId, notice, focus);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialog.current?.showModal();
        }}
        className={
          props.compact ? 'rn-button rn-button-add rn-button-icon' : 'rn-button rn-button-add'
        }
      >
        <Icon name="plus" />
        <span className={props.compact ? 'sr-only' : undefined}>{t('look.bar.add')}</span>
      </button>
      <dialog ref={dialog} aria-label={t('saved.add.title')} className="rn-dialog">
        <div className="rn-bridge rn-dialog-body">
          <AddRepoByName {...props.add} onShow={onShow} />
        </div>
        <button type="button" onClick={close} className="rn-ib rn-dialog-close">
          <Icon name="x" />
          <span className="sr-only">{t('look.dialog.close')}</span>
        </button>
      </dialog>
    </>
  );
}

export function NewFilterBar(props: NewFilterBarProps): ReactElement {
  const { t } = useT();
  const panelId = useId();
  const [panel, setPanel] = useState(false);
  return (
    <div className="rn-bar-area">
      <div
        role="group"
        aria-label={t('filters.label')}
        className={props.compact ? 'rn-bar rn-bar-compact' : 'rn-bar'}
      >
        <LanguageChip {...props} />
        <button
          type="button"
          aria-expanded={panel}
          aria-controls={panelId}
          onClick={() => {
            setPanel((was) => !was);
          }}
          className="rn-chip"
        >
          <Icon name="filter" size={16} />
          <span>{t('filters.label')}</span>
          <Icon name="chevron" size={15} />
        </button>
        <span className="rn-bar-gap" />
        <SortMenu sort={props.query.sort} onChange={props.onSortChange} variant="new" />
        <ViewModeToggle mode={props.listMode} onChange={props.onListModeChange} variant="new" />
        <SelectChip bulk={props.bulk} compact={props.compact} />
        <AddRepoDialog add={props.add} compact={props.compact} />
      </div>
      <div id={panelId} hidden={!panel} className="rn-bridge rn-filters-panel">
        {panel ? <FilterBar {...props} /> : null}
      </div>
    </div>
  );
}
