// T6.10 (FR-11, D20): the review of the tag suggestions for the selected repositories, from their
// topics and languages (suggest-tags.ts: at least 5 repositories a term, at most 30 terms). Each
// suggestion can be renamed, mapped to a live tag or kept as a new one, merged into another, and
// accepted or rejected (review-state.ts). Nothing is created here: the accepted ones become one
// bulk plan (`autoTag`), which goes to the preview, the apply and the undo log like any other
// bulk action.
import { useMemo, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { usePickerPlan, type PickerProps } from '@/features/bulk/BulkTagDialog';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import {
  acceptedAssignments,
  acceptedCount,
  reviewItemsOf,
  reviewReducer,
  type ReviewAction,
  type ReviewItem,
} from './review-state';
import { AUTO_TAG_LIMITS, suggestTags } from './suggest-tags';

type Dispatch = (action: ReviewAction) => void;

const FIELD = 'min-h-11 min-w-0 border-2 border-frame bg-bg px-3 text-ink disabled:text-ink3';
const TOGGLE =
  'min-h-11 cursor-pointer border-2 border-frame bg-bg px-3 font-bold text-ink aria-pressed:bg-inv aria-pressed:text-inv';

function Decision({ item, dispatch }: { readonly item: ReviewItem; readonly dispatch: Dispatch }) {
  const { t } = useT();
  const toggle = (decision: 'accepted' | 'rejected') => () => {
    dispatch({
      kind: 'decide',
      key: item.key,
      decision: item.decision === decision ? 'pending' : decision,
    });
  };
  return (
    <span className="flex gap-2">
      <button
        type="button"
        aria-pressed={item.decision === 'accepted'}
        onClick={toggle('accepted')}
        className={TOGGLE}
      >
        {t('autoTag.accept')}
      </button>
      <button
        type="button"
        aria-pressed={item.decision === 'rejected'}
        onClick={toggle('rejected')}
        className={TOGGLE}
      >
        {t('autoTag.reject')}
      </button>
    </span>
  );
}

function NameAndTag(props: {
  readonly item: ReviewItem;
  readonly vocabulary: readonly Tag[];
  readonly dispatch: Dispatch;
}): ReactElement {
  const { t } = useT();
  const { item, dispatch } = props;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        dir="auto"
        aria-label={t('autoTag.name', { term: item.term })}
        value={item.name}
        disabled={item.existingTagId !== null}
        onChange={(event) => {
          dispatch({ kind: 'rename', key: item.key, name: event.target.value });
        }}
        className={`${FIELD} flex-[1_1_160px]`}
      />
      <select
        aria-label={t('autoTag.map', { term: item.term })}
        value={item.existingTagId ?? ''}
        onChange={(event) => {
          dispatch({ kind: 'map', key: item.key, tagId: event.target.value || null });
        }}
        className={FIELD}
      >
        <option value="">{t('autoTag.map.new')}</option>
        {props.vocabulary.map((tag) => (
          <option key={tag.id} value={tag.id}>
            {tag.name}
          </option>
        ))}
      </select>
    </span>
  );
}

function MergeSelect(props: {
  readonly item: ReviewItem;
  readonly items: readonly ReviewItem[];
  readonly dispatch: Dispatch;
}): ReactElement {
  const { t } = useT();
  const { item } = props;
  const others = props.items.filter((other) => other.key !== item.key && other.mergedInto === null);
  return (
    <select
      aria-label={t('autoTag.merge', { term: item.term })}
      value={item.mergedInto ?? ''}
      onChange={(event) => {
        props.dispatch({ kind: 'merge', key: item.key, into: event.target.value || null });
      }}
      className={`${FIELD} self-start`}
    >
      <option value="">{t('autoTag.merge.none')}</option>
      {others.map((other) => (
        <option key={other.key} value={other.key}>
          {other.name}
        </option>
      ))}
    </select>
  );
}

function ReviewRow(props: {
  readonly item: ReviewItem;
  readonly items: readonly ReviewItem[];
  readonly vocabulary: readonly Tag[];
  readonly dispatch: Dispatch;
}): ReactElement {
  const { t } = useT();
  const { item } = props;
  const into = props.items.find((other) => other.key === item.mergedInto);
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3">
      <span className="flex flex-wrap items-baseline gap-x-3">
        <h3 dir="auto" className="font-bold">
          {item.term}
        </h3>
        <span className="text-sm text-ink2">
          {item.kinds.map((kind) => t(`autoTag.kind.${kind}`)).join(', ')}
        </span>
        <span className="text-sm">{t('autoTag.adds', { count: item.repoIds.length })}</span>
      </span>
      {into === undefined ? (
        <span className="flex flex-wrap items-center gap-2">
          <NameAndTag {...props} />
          <Decision item={item} dispatch={props.dispatch} />
        </span>
      ) : (
        <p className="text-sm font-bold">{t('autoTag.merged', { name: into.name })}</p>
      )}
      <MergeSelect {...props} />
    </li>
  );
}

export function AutoTagReview(props: PickerProps): ReactElement {
  const { t } = useT();
  const { vocabulary } = useLibraryServices();
  const suggestions = useMemo(
    () => suggestTags(props.targets, vocabulary),
    [props.targets, vocabulary],
  );
  const [items, setItems] = useState(() => reviewItemsOf(suggestions));
  const dispatch: Dispatch = (action) => {
    setItems((current) => reviewReducer(current, action));
  };
  const { error, go } = usePickerPlan(props);
  const count = acceptedCount(items);
  const { minRepos: min, maxSuggestions: max } = AUTO_TAG_LIMITS;
  return (
    <Dialog title={t('autoTag.title')} onClose={props.onClose}>
      <p className="text-sm text-ink2">{t('autoTag.body', { min, max })}</p>
      {items.length === 0 ? <p>{t('autoTag.empty', { min })}</p> : null}
      {items.length === 0 ? null : (
        <ul aria-label={t('autoTag.list')} className="flex flex-col border-t border-line">
          {items.map((item) => (
            <ReviewRow key={item.key} {...{ item, items, vocabulary, dispatch }} />
          ))}
        </ul>
      )}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={count === 0}
          onClick={() => go({ kind: 'autoTag', assignments: acceptedAssignments(items) })}
          className={`${PRIMARY} disabled:cursor-default disabled:opacity-60`}
        >
          {t('autoTag.preview', { count })}
        </button>
        <button type="button" onClick={props.onClose} className={SECONDARY}>
          {t('bulk.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
