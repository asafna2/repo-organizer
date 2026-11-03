// The current tab of a capture (T7.17, Capture.dc.html, PRD 3.10 M2 and L10): the link name, which
// the user may change, the kind and host found from the hostname alone (D38, nothing fetched),
// the exact address that will be saved, as text and never as a link, where it came from (the
// context menu or the active tab), and a note when token-like parts were taken out of it.
import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { linkKind } from './link-kind';
import { LinkKindIcon, linkKindLabel } from './LinkKindIcon';
import { LINK_TITLE_MAX, linkHost } from './link-schema';

export interface CaptureTabCardProps {
  readonly tab: CapturedTab;
  readonly title: string;
  readonly onTitleChange: (title: string) => void;
}

const HEADING = 'text-[12.5px] font-extrabold tracking-[0.08em]';
const FIELD = 'min-h-11 w-full border-2 border-frame bg-card px-2.5 text-[14.5px] text-ink';

export function CaptureTabCard({ tab, title, onTitleChange }: CaptureTabCardProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const kind = linkKind(tab.url);
  return (
    <section aria-labelledby={`${titleId}-heading`} className="flex flex-col gap-2">
      <h2 id={`${titleId}-heading`} className={`flex items-center justify-between ${HEADING}`}>
        <span>{t('capture.current')}</span>
        <span className="font-normal tracking-normal text-ink2">
          {t(tab.source === 'pending' ? 'capture.source.pending' : 'capture.source.tab')}
        </span>
      </h2>
      <div className="flex items-start gap-3 bg-soft p-3">
        <LinkKindIcon kind={kind} />
        <div className="flex min-w-0 flex-auto flex-col gap-1.5">
          <label htmlFor={titleId} className="sr-only">
            {t('capture.linkTitle')}
          </label>
          <input
            id={titleId}
            type="text"
            dir="auto"
            maxLength={LINK_TITLE_MAX}
            value={title}
            onChange={(event) => {
              onTitleChange(event.target.value);
            }}
            className={FIELD}
          />
          <span className="text-[12.5px] text-ink2">
            <span>{t(linkKindLabel(kind))}</span>
            <span aria-hidden="true" className="px-1 before:content-['·']" />
            <bdi dir="ltr" className="font-mono text-xs">
              {linkHost(tab.url)}
            </bdi>
          </span>
        </div>
      </div>
      <p className="flex flex-col gap-0.5 text-[12.5px]">
        <span className="text-ink2">{t('capture.url')}</span>
        <bdi dir="ltr" className="font-mono text-xs break-all text-ink">
          {tab.url}
        </bdi>
      </p>
      {tab.stripped ? (
        <p className="text-[12.5px] font-bold text-ink">{t('capture.stripped')}</p>
      ) : null}
    </section>
  );
}
