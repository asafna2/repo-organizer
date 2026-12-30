// The tags of the repository in its panel (T7.08): its stickers, and "+ Tag", which finds a tag
// of the vocabulary (`tags/search`) or creates one (`tags/create`) and adds it
// (`annotations/update`). Both writes run from a trusted event only. Removing a tag is not offered
// here: changes that take something away happen in the dashboard ("Edit in dashboard"). Code
// review M4: the field takes the focus when the adder opens, Escape or Cancel closes it, and the
// focus goes back to "+ Tag" when it closes, also after a tag was added. Security review LOW-2:
// "+ Tag" opens the adder from a trusted click only, since its field takes the focus. D63: an own
// fork's tags from its original follow its own, dashed and read-only, with a line that says they
// come from the original and change with it; "+ Tag" adds to the fork's own tags only. D65: after
// "Save in extension" (a trusted click on a host in sight) the adder is open from the start, and
// its field takes the focus only when it is lost or still in the panel, never from the page.
import { useEffect, useState, type ReactElement, type SyntheticEvent } from 'react';
import { normalizeTagName } from '@/features/tags/tag-normalize';
import { useFocusInScopeOnMount, useFocusReturn } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { RichMessage } from '@/shared/i18n/RichMessage';
import { useT } from '@/shared/i18n/use-t';
import type { AnnotationDetail, InheritedTags, TagChip } from '@/shared/messaging/protocol-inject';
import { err, ok, type Result } from '@/shared/result';
import { PlusIcon } from './inject-icons';
import { useInjectServices, useTrusted } from './inject-services';
import { closeOnEscape } from './panel-forms';
import { TagChips } from './SummaryParts';

export interface RepoPageTagsProps {
  readonly fullName: string;
  readonly tags: readonly TagChip[];
  /** D63: an own fork's tags from its original. */
  readonly inherited?: InheritedTags | undefined;
  /** D65: the adder is open from the start (after "Save in extension"). */
  readonly startAdding?: boolean;
  readonly onDetail: (detail: AnnotationDetail) => void;
}

const SUGGESTIONS = 8;

function useTagSearch(query: string): readonly TagChip[] {
  const { send } = useInjectServices();
  const [found, setFound] = useState<readonly TagChip[]>([]);
  useEffect(() => {
    let live = true;
    void send('tags/search', { query: query.trim(), limit: SUGGESTIONS }).then((answer) => {
      if (live && answer.success) {
        setFound(answer.data.tags);
      }
    });
    return () => {
      live = false;
    };
  }, [send, query]);
  return found;
}

interface TagAdderProps extends RepoPageTagsProps {
  readonly onDone: () => void;
}

function useAddTag({ fullName, onDetail, onDone }: TagAdderProps) {
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const [error, setError] = useState<MessageKey | null>(null);
  const idOf = async (choice: TagChip | string): Promise<Result<string, MessageKey>> => {
    if (typeof choice !== 'string') {
      return ok(choice.id);
    }
    const created = await send('tags/create', { name: choice });
    return created.success ? ok(created.data.tag.id) : err(created.error);
  };
  return {
    error,
    add: async (event: SyntheticEvent, choice: TagChip | string) => {
      if (!trusted(event)) {
        return;
      }
      const id = await idOf(choice);
      if (!id.success) {
        setError(id.error);
        return;
      }
      // Security review M-2: only the new tag; the answer carries the stored set.
      const answer = await send('annotations/update', { fullName, addTagId: id.data });
      if (!answer.success) {
        setError(answer.error);
        return;
      }
      onDetail(answer.data.annotation);
      onDone();
    },
  };
}

interface TagOptionsProps {
  readonly query: string;
  readonly own: readonly TagChip[];
  readonly onAdd: (event: SyntheticEvent, choice: TagChip | string) => void;
}

/** The matching tags the repository does not have yet, and "Create" for a new name. */
function TagOptions({ query, own, onAdd }: TagOptionsProps): ReactElement {
  const { t } = useT();
  const found = useTagSearch(query);
  const wanted = normalizeTagName(query);
  const options = found.filter((tag) => !own.some((mine) => mine.id === tag.id));
  const exists = found.some((tag) => normalizeTagName(tag.name) === wanted);
  return (
    <ul className="ro-options" aria-label={t('inject.tags.options')}>
      {options.map((tag) => (
        <li key={tag.id}>
          <button
            type="button"
            className="ro-btn"
            onClick={(event) => {
              onAdd(event, tag);
            }}
          >
            <bdi>{tag.name}</bdi>
          </button>
        </li>
      ))}
      {wanted === '' || exists ? null : (
        <li>
          <button
            type="button"
            className="ro-btn"
            data-variant="dashed"
            onClick={(event) => {
              onAdd(event, query.trim());
            }}
          >
            {t('inject.tags.create', { name: query.trim() })}
          </button>
        </li>
      )}
    </ul>
  );
}

function TagAdder(props: TagAdderProps): ReactElement {
  const { t } = useT();
  const [query, setQuery] = useState('');
  const { error, add } = useAddTag(props);
  const field = useFocusInScopeOnMount<HTMLInputElement>('.ro-panel');
  return (
    <div className="ro-form" onKeyDown={closeOnEscape(props.onDone)}>
      <input
        ref={field}
        className="ro-field"
        aria-label={t('inject.tags.field')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <TagOptions
        query={query}
        own={props.tags}
        onAdd={(event, choice) => void add(event, choice)}
      />
      <div className="ro-line">
        <button type="button" className="ro-btn" data-variant="plain" onClick={props.onDone}>
          {t('inject.tags.cancel')}
        </button>
        <span role="status" className="ro-error">
          {error === null ? null : t(error)}
        </span>
      </div>
    </div>
  );
}

export function RepoPageTags(props: RepoPageTagsProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const [adding, setAdding] = useState(props.startAdding === true);
  const [plus, focusPlusLater] = useFocusReturn<HTMLButtonElement>();
  const close = () => {
    focusPlusLater();
    setAdding(false);
  };
  return (
    <div className="ro-section">
      <h3 className="ro-section-title">{t('inject.tags.title')}</h3>
      <div className="ro-line">
        <TagChips tags={props.tags} inherited={props.inherited} />
        {adding ? null : (
          <button
            ref={plus}
            type="button"
            className="ro-btn"
            data-variant="dashed"
            aria-label={t('inject.tags.addLabel')}
            onClick={(event) => {
              setAdding(trusted(event));
            }}
          >
            <PlusIcon />
            {t('inject.tags.add')}
          </button>
        )}
      </div>
      {props.inherited === undefined ? null : (
        <p className="ro-muted ro-from-original">
          {/* The name stays one box that never splits across the sentence's lines (.ro-name). */}
          <RichMessage
            text={t('tags.fromOriginal.body')}
            slots={{
              parent: (
                <bdi dir="ltr" className="ro-name">
                  {props.inherited.from}
                </bdi>
              ),
            }}
          />
        </p>
      )}
      {adding ? <TagAdder {...props} onDone={close} /> : null}
    </div>
  );
}
