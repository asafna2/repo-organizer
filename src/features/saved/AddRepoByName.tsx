// T3.26, FR-19: save a repository in the extension by `owner/name` or its GitHub link, in the
// library's sidebar. The input passes Zod first (repo-name-input.ts): anything that is not a
// repository on github.com is refused and nothing is asked. Then one alias query looks it up
// (save-by-name.ts): an existing repository is saved with its metadata, a missing one is an error
// and nothing is saved, and one already in the library is pointed out, not added again. Either
// way "show it" opens its details. Review M4: the outcome goes into a status region that is on
// the page from the start. Review M5: a thrown error ends the busy state with a message. Review
// L8: "show it" explains a repository that has no row in the library yet instead of doing nothing
// (one that has a row opens as soon as the list has it). Try-out 2026-11-12 (D58): the details
// open on their own after the save, through the same check, and say what happened. Code review
// M2: on their own they take no focus (the user may be typing the next name), they do not replace
// a repository the user opened while the save ran, and a name typed meanwhile is never wiped.
import { useEffect, useId, useRef, useState, type ReactElement, type SyntheticEvent } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { err } from '@/shared/result';
import { repoNameInputSchema } from './repo-name-input';
import { saveRepoByName, type SaveByNameOutcome } from './save-by-name';
import { STORAGE_FAILURE, type ActionFailure } from './star-repo';

export interface AddRepoByNameProps {
  /**
   * Opens the details of a repository that was saved (`new`) or is already in the library
   * (`exists`). Try-out 2026-11-12: called on its own after the save (without the focus) and by
   * "Show it" (with the focus).
   */
  readonly onShow: (repoId: number, notice: SavedMark, focus: boolean) => void;
  /** The repository open in the details, or null: a save does not replace one opened meanwhile. */
  readonly openId?: number | null;
}

// A zero base width: the field takes only the room the sidebar has, so its default width (about
// 20 characters) never widens the sidebar, which would narrow the grid by a column.
const FIELD =
  'min-h-11 w-0 min-w-0 flex-auto border-2 border-frame bg-bg px-2.5 font-mono text-sm text-ink';

type Outcome =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'failed'; readonly failure: ActionFailure }
  | (SaveByNameOutcome & { readonly unlisted?: boolean });

function statusText(outcome: Outcome, t: Translate): string {
  switch (outcome.kind) {
    case 'busy':
      return t('saved.savingNow');
    case 'saved':
    case 'exists':
      return t(outcome.kind === 'saved' ? 'saved.add.done' : 'saved.add.exists', {
        name: outcome.fullName,
      });
    default:
      return '';
  }
}

function OutcomeLine(props: {
  readonly outcome: Outcome;
  readonly errorId: string;
  readonly onShow: (saved: SaveByNameOutcome, focus: boolean) => void;
}): ReactElement | null {
  const { t } = useT();
  const { outcome, errorId } = props;
  switch (outcome.kind) {
    case 'invalid':
    case 'failed':
      return (
        <p id={errorId} role="alert" className="text-sm font-bold text-danger">
          {outcome.kind === 'invalid'
            ? t('errors.saved.notRepoName')
            : t(outcome.failure.messageKey, outcome.failure.params)}
        </p>
      );
    case 'saved':
    case 'exists':
      return (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => {
              props.onShow(outcome, true);
            }}
            className="min-h-11 cursor-pointer font-bold underline underline-offset-3"
          >
            {t('saved.add.show')}
          </button>
          {outcome.unlisted === true ? <p className="text-sm">{t('saved.add.notListed')}</p> : null}
        </div>
      );
    default:
      return null;
  }
}

/** How the details tell a save from the sidebar: saved now, or in the library already. */
function noticeOf(outcome: SaveByNameOutcome): SavedMark {
  return outcome.kind === 'saved' ? 'new' : 'exists';
}

/** "Show it": the details open from the list, which has only repositories with a row. */
function useShowSaved(
  onShow: AddRepoByNameProps['onShow'],
  setOutcome: (update: (current: Outcome) => Outcome) => void,
) {
  const { stores } = useLibraryServices();
  return (saved: SaveByNameOutcome, focus: boolean): void => {
    void stores.db.repos
      .get(saved.repoId)
      .catch(() => undefined)
      .then((row) => {
        if (row === undefined) {
          setOutcome((current) =>
            current.kind === 'saved' || current.kind === 'exists'
              ? { ...current, unlisted: true }
              : current,
          );
        } else {
          onShow(saved.repoId, noticeOf(saved), focus);
        }
      });
  };
}

/** Code review M2: the repository open in the details now, for a save that ends later. */
function useLatest<T>(value: T): { readonly current: T } {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  return latest;
}

function useAddRepo({ onShow, openId = null }: AddRepoByNameProps) {
  const { stores, github } = useLibraryServices();
  const [value, setValue] = useState('');
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const show = useShowSaved(onShow, setOutcome);
  const openNow = useLatest(openId);
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const parsed = repoNameInputSchema.safeParse(value);
    if (!parsed.success) {
      setOutcome({ kind: 'invalid' });
      return;
    }
    const [submitted, openAtStart] = [value, openNow.current];
    setOutcome({ kind: 'busy' });
    void saveRepoByName({ stores, graphql: github.graphql }, parsed.data.fullName)
      .catch(() => err(STORAGE_FAILURE))
      .then((result) => {
        setOutcome(result.success ? result.data : { kind: 'failed', failure: result.error });
        if (!result.success) {
          return;
        }
        if (result.data.kind === 'saved') {
          setValue((current) => (current === submitted ? '' : current));
        }
        // Try-out 2026-11-12: the details open at once, unless the user opened another meanwhile.
        if (openNow.current === openAtStart) {
          show(result.data, false);
        }
      });
  };
  return { value, setValue, outcome, submit, show };
}

export function AddRepoByName(props: AddRepoByNameProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const add = useAddRepo(props);
  const invalid = add.outcome.kind === 'invalid' || add.outcome.kind === 'failed';
  const status = statusText(add.outcome, t);
  return (
    <form
      noValidate
      onSubmit={add.submit}
      aria-labelledby={`${id}-title`}
      className="mx-4 flex flex-col gap-2"
    >
      <h2 id={`${id}-title`} className="font-display text-[15px] font-normal">
        {t('saved.add.title')}
      </h2>
      <label htmlFor={id} className="text-[12.5px] font-bold text-ink2">
        {t('saved.add.label')}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          dir="ltr"
          value={add.value}
          placeholder={t('saved.add.placeholder')}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            add.setValue(event.target.value);
          }}
          className={FIELD}
        />
        <button
          type="submit"
          disabled={add.outcome.kind === 'busy'}
          className="min-h-11 flex-none cursor-pointer border-2 border-inv bg-inv px-3 font-bold text-inv"
        >
          {t('saved.add.submit')}
        </button>
      </div>
      <p role="status" className={status === '' ? 'sr-only' : 'text-sm [overflow-wrap:anywhere]'}>
        {status}
      </p>
      <OutcomeLine outcome={add.outcome} errorId={`${id}-error`} onShow={add.show} />
    </form>
  );
}
