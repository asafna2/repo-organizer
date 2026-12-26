// D64 (S01): the head of the new look's library: the view's title and three numbers, each from
// stored records (library-stats.ts): the repositories shown, with how many joined in each of the
// last 12 weeks and this week; how many have tags, with their share as a ring; and how many wait
// unsorted, with the way into the triage queue. A weekly change no stored date can tell is left
// out. The total keeps today's "N repositories" text for assistive tech. While the details are
// open, only the title shows.
import { useMemo, type ReactElement } from 'react';
import { SCOPE_TEXT, type LibraryScope } from '@/features/dashboard-ui/library-scopes';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { Icon } from './icons';
import { libraryBase, statsAt } from './library-stats';

export interface NewLibraryHeadProps {
  readonly scope: LibraryScope | null;
  /** The repositories the view shows. */
  readonly shown: readonly RepoView[];
  readonly now: number;
  /** The user data was read: until then every repository looks unsorted. */
  readonly userDataKnown: boolean;
  readonly onStartTriage: () => void;
  readonly compact: boolean;
}

const COUNT = new Intl.NumberFormat('en');
const RING = 2 * Math.PI * 17;

/** Twelve weeks of repositories joining, the newest at the end of the line. */
function Spark({ weeks }: { readonly weeks: readonly number[] }): ReactElement {
  const { t } = useT();
  const max = Math.max(1, ...weeks);
  return (
    <svg className="rn-spark" viewBox="0 0 104 34" role="img" aria-label={t('look.head.weeks')}>
      {weeks.map((count, index) => {
        const height = Math.max(3, (count / max) * 32);
        return (
          <rect
            // The weeks are a fixed list of twelve; the index is the week.
            key={index}
            x={(2 + index * 8.4).toFixed(1)}
            y={(34 - height).toFixed(1)}
            width="6"
            height={height.toFixed(1)}
            rx="2"
            className={index === weeks.length - 1 ? 'rn-spark-on' : undefined}
          />
        );
      })}
    </svg>
  );
}

function Ring({ percent }: { readonly percent: number }): ReactElement {
  const { t } = useT();
  const text = `${String(percent)}%`;
  return (
    <svg
      className="rn-ring"
      viewBox="0 0 44 44"
      role="img"
      aria-label={t('look.head.share', { percent })}
    >
      <circle className="rn-ring-track" cx="22" cy="22" r="17" />
      <circle
        className="rn-ring-on"
        cx="22"
        cy="22"
        r="17"
        strokeDasharray={`${((RING * percent) / 100).toFixed(1)} ${RING.toFixed(1)}`}
        transform="rotate(-90 22 22)"
      />
      <text
        x="22"
        y="22.5"
        textAnchor="middle"
        dominantBaseline="central"
        direction="ltr"
        aria-hidden="true"
      >
        {text}
      </text>
    </svg>
  );
}

function Week({ count }: { readonly count: number | null }): ReactElement | null {
  const { t } = useT();
  return count === null || count === 0 ? null : (
    // The sign goes inside the isolated number, so a right-to-left line keeps it before it.
    <em className="rn-kpi-week">{t('look.head.week', { change: `+${COUNT.format(count)}` })}</em>
  );
}

export function NewLibraryHead(props: NewLibraryHeadProps): ReactElement {
  const { t } = useT();
  const { shown, now, userDataKnown } = props;
  // Review V: the dates are read once per view; each step of the clock counts the weeks again.
  const base = useMemo(() => libraryBase(shown), [shown]);
  const stats = useMemo(() => statsAt(base, now, userDataKnown), [base, now, userDataKnown]);
  const title = t(SCOPE_TEXT[props.scope ?? 'custom'].title);
  return (
    <section className={props.compact ? 'rn-head rn-head-compact' : 'rn-head'}>
      <h1>{title}</h1>
      <p className="sr-only">{t('repos.count', { count: stats.total })}</p>
      {props.compact ? null : (
        <div className="rn-kpis">
          <div className="rn-kpi">
            <b aria-hidden="true">{COUNT.format(stats.total)}</b>
            <span className="rn-kpi-viz">
              {stats.weeks === null ? null : <Spark weeks={stats.weeks} />}
            </span>
            <span className="rn-kpi-label">
              <span aria-hidden="true">{t('look.head.repos')}</span>
              <Week count={stats.totalWeek} />
            </span>
          </div>
          <div className="rn-kpi">
            <b>{COUNT.format(stats.tagged)}</b>
            <span className="rn-kpi-viz">
              <Ring percent={stats.taggedPercent} />
            </span>
            <span className="rn-kpi-label">{t('look.head.tagged')}</span>
          </div>
          <div className="rn-kpi">
            <b>{stats.unsorted === null ? null : COUNT.format(stats.unsorted)}</b>
            <span className="rn-kpi-viz">
              <button type="button" onClick={props.onStartTriage} className="rn-kpi-go">
                <span>{t('triage.start')}</span>
                <Icon name="arrow" size={15} />
              </button>
            </span>
            <span className="rn-kpi-label">
              <span>{t('look.head.unsorted')}</span>
              <Week count={stats.unsortedWeek} />
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
