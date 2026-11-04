// The tags of the repository in its panel (T7.08): its stickers, and "+ Tag", which finds a tag
// of the vocabulary (`tags/search`) or creates one (`tags/create`) and adds it
// (`annotations/update`). Both writes run from a trusted event only. Removing a tag is not offered
// here: changes that take something away happen in the dashboard ("Edit in dashboard").
import { useEffect, useState, type ReactElement, type SyntheticEvent } from 'react';
import { normalizeTagName } from '@/features/tags/tag-normalize';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { AnnotationDetail, TagChip } from '@/shared/messaging/protocol-inject';
import { err, ok, type Result } from '@/shared/result';
import { PlusIcon } from './inject-icons';
import { useInjectServices, useTrusted } from './inject-services';
import { TagChips } from './SummaryParts';

export interface RepoPageTagsProps {
  readonly fullName: string;
  readonly tags: readonly TagChip[];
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

function TagAdder(props: TagAdderProps): ReactElement {
  const { t } = useT();
  const [query, setQuery] = useState('');
  const found = useTagSearch(query);
  const { error, add } = useAddTag(props);
  const wanted = normalizeTagName(query);
  const options = found.filter((tag) => !props.tags.some((own) => own.id === tag.id));
  const exists = found.some((tag) => normalizeTagName(tag.name) === wanted);
  return (
    <div className="ro-form">
      <input
        className="ro-field"
        aria-label={t('inject.tags.field')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <ul className="ro-options" aria-label={t('inject.tags.options')}>
        {options.map((tag) => (
          <li key={tag.id}>
            <button type="button" className="ro-btn" onClick={(event) => void add(event, tag)}>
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
              onClick={(event) => void add(event, query.trim())}
            >
              {t('inject.tags.create', { name: query.trim() })}
            </button>
          </li>
        )}
      </ul>
      <span role="status" className="ro-error">
        {error === null ? null : t(error)}
      </span>
    </div>
  );
}

export function RepoPageTags(props: RepoPageTagsProps): ReactElement {
  const { t } = useT();
  const [adding, setAdding] = useState(false);
  return (
    <div className="ro-section">
      <h3 className="ro-section-title">{t('inject.tags.title')}</h3>
      <div className="ro-line">
        <TagChips tags={props.tags} />
        {adding ? null : (
          <button
            type="button"
            className="ro-btn"
            data-variant="dashed"
            aria-label={t('inject.tags.addLabel')}
            onClick={() => {
              setAdding(true);
            }}
          >
            <PlusIcon />
            {t('inject.tags.add')}
          </button>
        )}
      </div>
      {adding ? (
        <TagAdder
          {...props}
          onDone={() => {
            setAdding(false);
          }}
        />
      ) : null}
    </div>
  );
}
