// The owner picker of the import route (T7.22, FR-19, D45, D46, D47, OrgImport.dc.html), in the
// dashboard's Catalog style: how many repositories the owner has, forks and archived hidden behind
// a switch with a visible count, one mode for all rows (save in the extension by default, star on
// GitHub only with Starring write), the new folder named after the owner, and per row a checkbox
// and its own star or save. Rows already starred or saved are marked and cannot be picked. A plain
// list: at most 500 rows (five pages of `owner/listRepos`), read one page at a time, the next one
// on "Load more" (UI security review L-4); past the fifth page it says the list stops there (L5).
// Try-out 2026-11-08: "Select all shown" above the list (the library's wording) picks every shown
// row that can still be added, and reads mixed while only some are picked. Not in the design.
// Round 2 (#15): the counts say how many of the listed rows are in the library already (their rows
// are marked and cannot be picked), since the bar on github.com never says it (UI review L-3).
// Code review L-D (PickerMoreRows.tsx): when "Load more" leaves after the last page or the cap, the
// focus it had goes to the first new row that can be picked, or to the cap message.
// The user's question (2026-11-12): when a top-level folder of the owner's name exists, the folder
// choice names it as the existing folder the import fills (D47), not a new one; until the folders
// are read, the choice is busy (aria-busy), since its name may still change (code review L6).
import { useId, useLayoutEffect, useRef, type ReactElement } from 'react';
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';
import { useT } from '@/shared/i18n/use-t';
import { BookmarkIcon, StarIcon } from '@/shared/ui/icons';
import { PickerMoreRows, useLoadMoreFocus } from './PickerMoreRows';
import type { ReadyListing } from './use-owner-listing';
import {
  actionOf,
  choiceCounts,
  pickState,
  withAllPicked,
  withMode,
  withOverride,
  withPick,
  type ImportAction,
  type ImportChoices,
} from './import-choices';
import { visibleRows } from './picker-rows';

export interface OwnerPickerProps {
  readonly login: string;
  readonly listing: ReadyListing;
  readonly choices: ImportChoices;
  readonly onChoicesChange: (choices: ImportChoices) => void;
  readonly showHidden: boolean;
  /** A live top-level folder of the owner's name exists: the import fills it (D47). Null: unread. */
  readonly ownerFolderExists: boolean | null;
  readonly onShowHiddenChange: (show: boolean) => void;
  readonly onPreview: (shown: readonly OwnerRepoRow[]) => void;
  /** Reads the next page of the owner's repositories. */
  readonly onLoadMore: () => void;
  readonly onChangeToken: () => void;
  readonly busy: boolean;
}

const CHECK = 'size-[18px] flex-none accent-current';
const CHIP = 'inline-flex h-5 flex-none items-center border border-line px-1.5 text-xs text-ink2';

function Counts(props: OwnerPickerProps): ReactElement {
  const { t } = useT();
  const { rows, ownerType, skipped, hasNext } = props.listing;
  const { hidden } = visibleRows(rows, props.showHidden);
  const there = rows.filter((row) => row.state !== 'new').length;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5">
      <span className="text-sm">
        {hasNext
          ? t('ownerImport.countSoFar', { count: rows.length })
          : t(`ownerImport.count.${ownerType}`, { count: rows.length })}
      </span>
      {there === 0 ? null : (
        <span className="text-sm">
          {t('ownerImport.inLibrary', { count: there, total: rows.length })}
        </span>
      )}
      <span className="text-sm text-ink2">
        {props.showHidden
          ? t('ownerImport.hiddenShown')
          : hidden > 0
            ? t('ownerImport.hidden', { count: hidden })
            : null}
      </span>
      <span className="flex-auto" />
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={props.showHidden}
          onChange={(event) => {
            props.onShowHiddenChange(event.target.checked);
          }}
          className={CHECK}
        />
        <span>{t('ownerImport.showHidden')}</span>
      </label>
      {skipped > 0 ? (
        <p className="w-full text-sm text-ink2">{t('ownerImport.skipped', { count: skipped })}</p>
      ) : null}
    </div>
  );
}

function ModeButton(props: {
  readonly mode: ImportAction;
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly onPick: () => void;
}): ReactElement {
  const { t } = useT();
  const Icon = props.mode === 'star' ? StarIcon : BookmarkIcon;
  return (
    <button
      type="button"
      aria-pressed={props.pressed}
      aria-disabled={props.disabled}
      data-state={props.pressed ? 'active' : undefined}
      data-hl="active"
      onClick={props.disabled ? undefined : props.onPick}
      className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-[13px] ${
        props.disabled ? 'cursor-not-allowed text-ink3' : 'cursor-pointer'
      } ${props.pressed ? 'font-bold' : ''}`}
    >
      <Icon className="size-[15px]" />
      <span>{t(props.mode === 'star' ? 'ownerImport.mode.star' : 'ownerImport.mode.save')}</span>
    </button>
  );
}

/** The folder named after the owner: a new one, or the existing one the import fills (D47). */
function OwnerFolderChoice(props: OwnerPickerProps): ReactElement {
  const { t } = useT();
  const { choices, onChoicesChange, ownerFolderExists } = props;
  const label = ownerFolderExists === true ? 'ownerImport.folderExisting' : 'ownerImport.folder';
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[13px]">
      <input
        type="checkbox"
        checked={choices.ownerFolder}
        aria-busy={ownerFolderExists === null}
        onChange={(event) => {
          onChoicesChange({ ...choices, ownerFolder: event.target.checked });
        }}
        className={CHECK}
      />
      <span>{t(label, { login: props.login })}</span>
    </label>
  );
}

function ModeRow(props: OwnerPickerProps): ReactElement {
  const { t } = useT();
  const { choices, onChoicesChange } = props;
  const { canWriteStars } = props.listing;
  const pick = (mode: ImportAction) => () => {
    onChoicesChange(withMode(choices, mode));
  };
  const starOn = canWriteStars && choices.mode === 'star';
  return (
    <div className="flex flex-col gap-2 border-b border-line py-2">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <span className="text-[13px]">{t('ownerImport.forAll')}</span>
        <div
          role="group"
          aria-label={t('ownerImport.modeGroup')}
          className="inline-flex divide-x divide-line border border-line"
        >
          <ModeButton mode="save" pressed={!starOn} disabled={false} onPick={pick('save')} />
          <ModeButton
            mode="star"
            pressed={starOn}
            disabled={!canWriteStars}
            onPick={pick('star')}
          />
        </div>
        <OwnerFolderChoice {...props} />
      </div>
      {canWriteStars ? null : <NoStarWriteNote onChangeToken={props.onChangeToken} />}
    </div>
  );
}

/** Without Starring write the star mode is off; one line says why, with the token step. */
function NoStarWriteNote(props: { readonly onChangeToken: () => void }): ReactElement {
  const { t } = useT();
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink2">
      <span>{t('ownerImport.noStarWrite')}</span>
      <button
        type="button"
        onClick={props.onChangeToken}
        className="min-h-11 cursor-pointer font-bold underline"
      >
        {t('ownerImport.permissions')}
      </button>
    </p>
  );
}

/** Picks every shown row that can still be added, or clears them when all are picked. */
function SelectShown(props: OwnerPickerProps & { readonly shown: readonly OwnerRepoRow[] }) {
  const { t } = useT();
  const { choices, shown } = props;
  const box = useRef<HTMLInputElement>(null);
  const state = pickState(choices, shown);
  const none = shown.every((row) => row.state !== 'new');
  useLayoutEffect(() => {
    if (box.current !== null) {
      // eslint-disable-next-line functional/immutable-data -- a mixed checkbox has no attribute; the property is the platform's only way.
      box.current.indeterminate = state === 'some';
    }
  }, [state]);
  return (
    <div className="flex items-center border-b border-line py-1">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[13.5px] font-bold has-disabled:cursor-default has-disabled:text-ink3">
        <input
          ref={box}
          type="checkbox"
          checked={state === 'all'}
          disabled={none}
          onChange={() => {
            props.onChoicesChange(withAllPicked(choices, shown, state !== 'all'));
          }}
          className={CHECK}
        />
        <span>{t('bulk.selectAll')}</span>
      </label>
    </div>
  );
}

function RowToggle(props: {
  readonly row: OwnerRepoRow;
  readonly action: ImportAction;
  readonly onToggle: () => void;
}): ReactElement {
  const { t } = useT();
  const star = props.action === 'star';
  const choice = t(star ? 'ownerImport.row.star' : 'ownerImport.row.save');
  // UI review L4: the name keeps the visible choice ("Star" or "In extension") and adds the
  // repository (WCAG 2.5.3, 4.1.2); the title says what a press does.
  return (
    <button
      type="button"
      aria-label={t('ownerImport.row.toggleName', { choice, name: props.row.name })}
      title={t('ownerImport.row.toggle', { name: props.row.name })}
      onClick={props.onToggle}
      className="inline-flex min-h-11 min-w-24 flex-none cursor-pointer items-center justify-center gap-1.5 border border-line px-3 text-[13px]"
    >
      {star ? (
        <StarIcon filled className="size-[15px]" />
      ) : (
        <BookmarkIcon className="size-[15px]" />
      )}
      <span className={star ? 'font-bold' : undefined}>{choice}</span>
    </button>
  );
}

function PickerRow(props: OwnerPickerProps & { readonly row: OwnerRepoRow }): ReactElement {
  const { t } = useT();
  const { row, choices, onChoicesChange } = props;
  const { canWriteStars } = props.listing;
  const isNew = row.state === 'new';
  const action = actionOf(choices, row.id, canWriteStars);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1">
      <label className="flex min-h-[52px] min-w-0 flex-[1_1_280px] cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          aria-label={row.name}
          disabled={!isNew}
          checked={isNew && choices.picked.has(row.id)}
          onChange={(event) => {
            onChoicesChange(withPick(choices, row.id, event.target.checked));
          }}
          className={CHECK}
        />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <bdi dir="ltr" className="min-w-0 truncate font-mono text-[13px] font-bold">
              {row.name}
            </bdi>
            {row.isFork ? <span className={CHIP}>{t('ownerImport.fork')}</span> : null}
            {row.isArchived ? <span className={CHIP}>{t('ownerImport.archived')}</span> : null}
          </span>
          <span dir="auto" className="truncate text-[12.5px] text-ink2">
            {row.description ?? t('card.noDescription')}
          </span>
        </span>
      </label>
      {isNew ? null : (
        <span className="text-[13px] text-ink2">
          {t(row.state === 'starred' ? 'ownerImport.state.starred' : 'ownerImport.state.saved')}
        </span>
      )}
      {isNew && canWriteStars ? (
        <RowToggle
          row={row}
          action={action}
          onToggle={() => {
            onChoicesChange(withOverride(choices, row.id, action === 'star' ? 'save' : 'star'));
          }}
        />
      ) : null}
    </li>
  );
}

function Footer(props: OwnerPickerProps & { readonly shown: readonly OwnerRepoRow[] }) {
  const { t } = useT();
  const counts = choiceCounts(props.choices, props.shown, props.listing.canWriteStars);
  const enabled = counts.chosen > 0 && !props.busy;
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 py-3">
      <span className="min-w-0 flex-[1_1_280px] text-[13.5px]">
        {counts.chosen === 0
          ? t('ownerImport.noneChosen')
          : t('ownerImport.chosen', {
              count: counts.chosen,
              stars: counts.stars,
              saves: counts.saves,
            })}
      </span>
      <button
        type="button"
        aria-disabled={!enabled}
        onClick={
          enabled
            ? () => {
                props.onPreview(props.shown);
              }
            : undefined
        }
        className={`min-h-11 border-2 px-[18px] font-bold ${enabled ? 'cursor-pointer border-inv bg-inv text-inv' : 'cursor-not-allowed border-line bg-soft text-ink3'}`}
      >
        {t('ownerImport.preview')}
      </button>
    </div>
  );
}

export function OwnerPicker(props: OwnerPickerProps): ReactElement {
  const { t } = useT();
  const listId = useId();
  const { rows: shown } = visibleRows(props.listing.rows, props.showHidden);
  const { listRef, capRef, loadMore } = useLoadMoreFocus(
    props.listing,
    shown.length,
    props.onLoadMore,
  );
  return (
    <section
      aria-labelledby={listId}
      className="flex flex-col border-[1.5px] border-frame bg-card px-3.5"
    >
      <h2 id={listId} className="sr-only">
        {t('ownerImport.list', { login: props.login })}
      </h2>
      <Counts {...props} />
      <ModeRow {...props} />
      <SelectShown {...props} shown={shown} />
      <ul
        ref={listRef}
        tabIndex={-1}
        aria-label={t('ownerImport.list', { login: props.login })}
        className="flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame"
      >
        {shown.map((row) => (
          <PickerRow key={row.id} {...props} row={row} />
        ))}
      </ul>
      <PickerMoreRows listing={props.listing} onLoadMore={loadMore} capRef={capRef} />
      <Footer {...props} shown={shown} />
    </section>
  );
}
