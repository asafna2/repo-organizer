// T3.18, FR-17: the links of one repository in the details pane (Main.dc.html): the heading with
// the number of links, the list in display order (live, so a change anywhere shows at once), and
// the form that adds one. A failed edit, move or removal is an alert above the form. Moves and
// removals run one after the other and keep the focus with the user (use-link-actions.ts).
import { useId, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { LinkForm } from './LinkForm';
import { LinkItem } from './LinkItem';
import { linkErrorText } from './link-messages';
import type { LinkError, LinkStore } from './link-store';
import { useLinkActions } from './use-link-actions';
import { useLiveLinks } from './use-live-links';

export interface LinksSectionProps {
  readonly repoId: number;
  readonly store: LinkStore;
}

function Heading({
  id,
  count,
  heading,
}: {
  readonly id: string;
  readonly count: number;
  readonly heading: RefObject<HTMLHeadingElement | null>;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h3 ref={heading} id={id} tabIndex={-1} className="font-display text-[19px] font-normal">
        {t('details.links')}
      </h3>
      {count === 0 ? null : (
        <span className="text-[12.5px] text-ink2">{t('links.count', { count })}</span>
      )}
    </div>
  );
}

export function LinksSection({ repoId, store }: LinksSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const { links, failed } = useLiveLinks(store, repoId);
  const [error, setError] = useState<LinkError | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const elements = useMemo(() => ({ list, heading }), []);
  const actions = useLinkActions(store, links, setError, elements);
  const count = links?.length ?? 0;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <Heading id={headingId} count={count} heading={heading} />
      {links === null ? null : count === 0 ? (
        <p className="text-sm text-ink2">{t('links.none')}</p>
      ) : (
        <ul ref={list} className="flex flex-col border-[1.5px] border-frame">
          {links.map((link, index) => (
            <LinkItem
              key={link.id}
              {...{ link, index, store }}
              total={count}
              onResult={setError}
              onMove={(action) => {
                actions.move(link.id, action);
              }}
              onRemove={() => {
                actions.remove(link.id);
              }}
            />
          ))}
        </ul>
      )}
      {error === null && !failed ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error === null ? t('errors.links.read') : linkErrorText(error, t)}
        </p>
      )}
      <LinkForm repoId={repoId} store={store} />
    </section>
  );
}
