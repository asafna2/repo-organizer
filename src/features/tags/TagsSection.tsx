// Try-out 2026-11-08 (Main.dc.html `secTags`): the "Tags" part of the sidebar. It lists the tags
// in use with their sticker colour, their name and how many repositories still on GitHub have
// them, most used first (filters.ts tagFacets), in the sidebar's rows. Choosing a tag shows the
// library with it (the hash's `tags`); the current one is inverted and its count takes the
// highlight as the active state (D50), like an owner. Choosing it again, or the clear shown while
// any tag filters, ends the filter. Managing tags (rename, merge, delete, colour, FR-03) stays in
// the settings. Deviation: the design draws wrapped stickers with an ink ring for the current
// one; rows keep the active state of the other sections and room for the count.
import { useId, useMemo, type ReactElement } from 'react';
import { SIDEBAR_BUTTON, SIDEBAR_HEADING } from '@/features/folders/folder-ui';
import { tagFacets, type TagFacet } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { TagBadge } from './TagBadge';

export interface TagsSectionProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The tag ids the library is filtered by (the hash's `tags`); empty when none. */
  readonly current: readonly string[];
  readonly onSelect: (id: string) => void;
  readonly onClear: () => void;
}

function TagButton(props: {
  readonly facet: TagFacet;
  readonly pressed: boolean;
  readonly onPick: () => void;
}): ReactElement {
  const { facet, pressed } = props;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-state={pressed ? 'active' : undefined}
      onClick={props.onPick}
      className={SIDEBAR_BUTTON}
    >
      {/* The sticker may not grow past the row, so a long name ends in an ellipsis. */}
      <span className="flex min-w-0 flex-auto *:max-w-full">
        <TagBadge tag={facet.tag} />
      </span>
      <span data-hl="active" className="px-1.5 font-mono text-[13px]">
        {facet.count}
      </span>
    </button>
  );
}

/** The heading, with the clear while any tag filters (also one the list does not show). */
function SectionHead(props: {
  readonly id: string;
  readonly filtering: boolean;
  readonly onClear: () => void;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 pe-3">
      <h2 id={props.id} className={SIDEBAR_HEADING}>
        {t('tags.sidebar.title')}
      </h2>
      {props.filtering ? (
        <button
          type="button"
          onClick={props.onClear}
          className="min-h-11 cursor-pointer px-2 text-[13px] font-bold text-ink underline underline-offset-3"
        >
          {t('tags.sidebar.clear')}
        </button>
      ) : null}
    </div>
  );
}

export function TagsSection({ views, current, onSelect, onClear }: TagsSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const facets = useMemo(
    () => tagFacets((views ?? []).filter((view) => view.status !== 'gone')),
    [views],
  );
  // One tag is the view the sidebar marks; several (a hand-made link) mark none.
  const active = current.length === 1 ? (current[0] ?? null) : null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col border-b border-line">
      <SectionHead id={headingId} filtering={current.length > 0} onClear={onClear} />
      {views !== null && facets.length === 0 ? (
        <p className="px-5 pb-3 text-sm text-ink2">{t('tags.sidebar.empty')}</p>
      ) : null}
      {facets.map((facet) => {
        const pressed = facet.tag.id === active;
        return (
          <TagButton
            key={facet.tag.id}
            facet={facet}
            pressed={pressed}
            onPick={() => {
              if (pressed) {
                onClear();
              } else {
                onSelect(facet.tag.id);
              }
            }}
          />
        );
      })}
    </section>
  );
}
