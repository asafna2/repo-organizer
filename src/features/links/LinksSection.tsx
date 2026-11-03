// T3.18, FR-17: the links of one repository in the details pane (Main.dc.html): the heading with
// the number of links, the list in display order (live, so a change anywhere shows at once), and
// the form that adds one. A failed edit, move or removal is an alert above the form.
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { LinkForm } from './LinkForm';
import { LinkItem } from './LinkItem';
import { linkErrorText } from './link-messages';
import type { LinkError, LinkStore } from './link-store';
import { useLiveLinks } from './use-live-links';

export interface LinksSectionProps {
  readonly repoId: number;
  readonly store: LinkStore;
}

export function LinksSection({ repoId, store }: LinksSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const links = useLiveLinks(store, repoId);
  const [error, setError] = useState<LinkError | null>(null);
  const count = links?.length ?? 0;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={headingId} className="font-display text-[19px] font-normal">
          {t('details.links')}
        </h3>
        {count === 0 ? null : (
          <span className="text-[12.5px] text-ink2">{t('links.count', { count })}</span>
        )}
      </div>
      {links === null ? null : count === 0 ? (
        <p className="text-sm text-ink2">{t('links.none')}</p>
      ) : (
        <ul className="flex flex-col border-[1.5px] border-frame">
          {links.map((link, index) => (
            <LinkItem key={link.id} {...{ link, index, store }} total={count} onResult={setError} />
          ))}
        </ul>
      )}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {linkErrorText(error, t)}
        </p>
      )}
      <LinkForm repoId={repoId} store={store} />
    </section>
  );
}
