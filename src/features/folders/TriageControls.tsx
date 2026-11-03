// T4.08 (Triage.dc.html): the buttons under the triage card, each with its key, and the legend of
// the keys. The buttons do what the keys do, so the queue works with a pointer too; "Open on
// GitHub" is a link into a new tab without an opener. Key letters are shown left to right.
import type { ReactElement, ReactNode } from 'react';
import { FOLLOW_UP_TRIAGE_KEY } from '@/features/follow-ups/triage-key';
import type { RepoView } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { TRIAGE_KEYS, type TriageAction } from './triage-keys';
import type { TriageQueue } from './use-triage-queue';

const CONTROL =
  'inline-flex min-h-11 cursor-pointer items-center gap-2.5 border-2 border-frame bg-bg ps-2.5 pe-4 font-medium text-ink';

function Kbd({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center border-[1.5px] border-frame px-1 font-mono text-[13px] leading-none font-bold">
      {children}
    </kbd>
  );
}

export interface TriageButtonsProps {
  readonly repo: RepoView;
  readonly keys: Readonly<Record<TriageAction, string>>;
  readonly queue: TriageQueue;
  readonly onSkip: () => void;
}

export function TriageButtons({ repo, keys, queue, onSkip }: TriageButtonsProps): ReactElement {
  const { t } = useT();
  const buttons: readonly (readonly [TriageAction, MessageKey, () => void])[] = [
    ['previous', 'triage.previous', queue.previous],
    ['next', 'triage.next', queue.next],
    ['skip', 'triage.skip', onSkip],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {buttons.map(([action, label, onClick]) => (
        <button
          key={action}
          type="button"
          aria-keyshortcuts={keys[action]}
          onClick={onClick}
          className={CONTROL}
        >
          <span aria-hidden="true">
            <Kbd>{keys[action]}</Kbd>
          </span>
          <span>{t(label)}</span>
        </button>
      ))}
      <a
        href={repo.htmlUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-keyshortcuts={keys.open}
        className={CONTROL}
      >
        <span aria-hidden="true">
          <Kbd>{keys.open}</Kbd>
        </span>
        <span>{t('triage.open')}</span>
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
    </div>
  );
}

const LEGEND: readonly { readonly keys: readonly string[]; readonly label: MessageKey }[] = [
  { keys: [TRIAGE_KEYS.tag], label: 'triage.key.tag' },
  { keys: [TRIAGE_KEYS.folder], label: 'triage.key.folder' },
  // Phase 5 (T5.07): the follow-up picker.
  { keys: [FOLLOW_UP_TRIAGE_KEY], label: 'triage.key.followUp' },
  { keys: [TRIAGE_KEYS.next, TRIAGE_KEYS.previous], label: 'triage.key.navigate' },
  { keys: [TRIAGE_KEYS.skip], label: 'triage.key.skip' },
  { keys: [TRIAGE_KEYS.open], label: 'triage.key.open' },
];

export function TriageLegend(): ReactElement {
  const { t } = useT();
  return (
    <p className="flex flex-wrap items-center gap-x-[18px] gap-y-2 border-[1.5px] border-dashed border-frame px-3.5 py-2.5 text-[13px] text-ink2">
      <span className="text-[12.5px] font-extrabold tracking-[0.08em] text-ink uppercase">
        {t('triage.keys')}
      </span>
      {LEGEND.map(({ keys, label }) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span dir="ltr" className="inline-flex items-center gap-1 text-ink">
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </span>
          <span>{t(label)}</span>
        </span>
      ))}
    </p>
  );
}
