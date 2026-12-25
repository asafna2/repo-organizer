// T4.20, FR-20, D48 (Main.dc.html): the "Owners" part of the sidebar. The repositories group by
// their owner on their own (owner-groups.ts): every owner with its count of active repositories
// from all three sources, largest first, the 8 largest shown and the rest behind a "more" button.
// The section's icon is a building, not the folders' folder, since nobody makes these groups by
// hand. Choosing an owner filters the library (the hash's `owner`); the current one is inverted
// and its count takes the highlight as the active state (D50). An owner chosen from 'more' keeps
// the list open until the user asks for fewer (Phase 4 review L4: 'Show fewer' always works).
// D64: the new look draws each owner's row with the owner's letter on a disc (`renderMark`).
import { useId, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { SIDEBAR_BUTTON, SIDEBAR_HEADING } from '@/features/folders/folder-ui';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { OwnerIcon } from '@/shared/ui/icons';
import { ownerGroups, type OwnerGroup } from './owner-groups';

export interface OwnersSectionProps {
  readonly views: readonly RepoView[] | null;
  /** The owner the library is filtered by, or null. */
  readonly current: string | null;
  readonly onSelect: (login: string) => void;
  /** The mark at the start of an owner's row; the building icon when not given. */
  readonly renderMark?: (login: string) => ReactNode;
}

function OwnerButton(props: {
  readonly group: OwnerGroup;
  readonly pressed: boolean;
  readonly onSelect: (login: string) => void;
  readonly renderMark: ((login: string) => ReactNode) | undefined;
}): ReactElement {
  const { group, pressed, renderMark } = props;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-state={pressed ? 'active' : undefined}
      onClick={() => {
        props.onSelect(group.login);
      }}
      className={SIDEBAR_BUTTON}
    >
      {renderMark === undefined ? <OwnerIcon className="size-4" /> : renderMark(group.login)}
      <bdi
        dir="ltr"
        className="min-w-0 flex-auto truncate text-start font-mono text-[13.5px] rtl:text-end"
      >
        {group.login}
      </bdi>
      <span data-hl="active" className="px-1.5 font-mono text-[13px]">
        {group.count}
      </span>
    </button>
  );
}

export function OwnersSection({
  views,
  current,
  onSelect,
  renderMark,
}: OwnersSectionProps): ReactElement | null {
  const { t } = useT();
  const headingId = useId();
  const groups = useMemo(() => ownerGroups(views ?? []), [views]);
  // null: open while the current owner is one of 'more'; then what the user chose.
  const [open, setOpen] = useState<boolean | null>(null);
  const currentKey = current?.toLowerCase() ?? null;
  const showMore = open ?? groups.more.some((group) => group.login.toLowerCase() === currentKey);
  if (groups.shown.length === 0) {
    return null;
  }
  const rows = showMore ? [...groups.shown, ...groups.more] : groups.shown;
  return (
    <section aria-labelledby={headingId} className="flex flex-col border-b border-line">
      <h2 id={headingId} className={`${SIDEBAR_HEADING} flex flex-wrap items-center gap-x-2`}>
        <OwnerIcon className="size-4" />
        <span>{t('owners.title')}</span>
        <span className="font-sans text-[12.5px] text-ink2">{t('owners.auto')}</span>
      </h2>
      {rows.map((group) => (
        <OwnerButton
          key={group.login}
          {...{ group, onSelect, renderMark }}
          pressed={group.login.toLowerCase() === currentKey}
        />
      ))}
      {groups.more.length === 0 ? null : (
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => {
            setOpen(!showMore);
          }}
          className="flex min-h-11 w-full cursor-pointer items-center border-t border-line px-5 text-start font-bold text-ink underline underline-offset-3"
        >
          {showMore ? t('owners.less') : t('owners.more', { count: groups.more.length })}
        </button>
      )}
    </section>
  );
}
