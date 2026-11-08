// T2.16, PRD 3.9: the token permissions onboarding asks for. Gate G4 interim default (spike not
// run yet): the broad set, All repositories + Metadata: Read-only + Contents: Read-only, until S4
// shows whether Contents is needed for private repos. Starring write (P3, P6, P7) and Gists (P8)
// are optional and marked so. Permission names, tabs and levels are GitHub's own (English) labels.
// Try-out 2026-11-08: GitHub's form has two tabs, Repositories and Account, each with its own
// "Add permissions" button, adds Metadata by itself and names the levels "Read-only" and "Read
// and write"; the rows follow the form's order and say which tab holds each permission.
import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';

interface PermissionRow {
  readonly name: string;
  /** GitHub's tab for the permission; null for the repository access, a section of its own. */
  readonly tab: 'Repositories' | 'Account' | null;
  readonly level: string;
  readonly why: MessageKey;
  readonly optional: boolean;
  /** GitHub adds it by itself (Metadata comes with any repository permission). */
  readonly auto?: boolean;
}

const READ_ONLY = 'Read-only';
const READ_WRITE = 'Read and write';

const ROWS: readonly PermissionRow[] = [
  {
    name: 'Repository access',
    tab: null,
    level: 'All repositories',
    why: 'perm.repoAccess',
    optional: false,
  },
  // Gate G4 interim default (spike not run yet): Contents: Read-only stays until S4 decides.
  {
    name: 'Contents',
    tab: 'Repositories',
    level: READ_ONLY,
    why: 'perm.contents',
    optional: false,
  },
  {
    name: 'Metadata',
    tab: 'Repositories',
    level: READ_ONLY,
    why: 'perm.metadata',
    optional: false,
    auto: true,
  },
  { name: 'Starring', tab: 'Account', level: READ_ONLY, why: 'perm.starring', optional: false },
  { name: 'Starring', tab: 'Account', level: READ_WRITE, why: 'perm.starWrite', optional: true },
  { name: 'Gists', tab: 'Account', level: READ_WRITE, why: 'perm.gists', optional: true },
];

const CHIP =
  'inline-flex h-[22px] items-center border-[1.5px] border-frame px-1.5 text-xs font-bold';

const HEAD = 'pb-2 pe-3.5 text-start text-[12.5px] font-extrabold tracking-[0.08em] text-ink3';
const CELL = 'border-t border-line py-3 pe-3.5 align-top';

function Row({ row }: { readonly row: PermissionRow }): ReactElement {
  const { t } = useT();
  return (
    <tr>
      <td className={CELL}>
        <bdi dir="ltr" className="font-mono text-[13.5px] font-bold">
          {row.name}
        </bdi>
      </td>
      <td className={CELL}>
        {row.tab === null ? null : (
          <bdi dir="ltr" className="font-mono text-[13px]">
            {row.tab}
          </bdi>
        )}
      </td>
      <td className={CELL}>
        <span className="flex flex-col items-start gap-1">
          <bdi dir="ltr" className="font-mono text-[13px]">
            {row.level}
          </bdi>
          {row.optional ? (
            <span className={`${CHIP} border-dashed`}>{t('perm.optional')}</span>
          ) : null}
          {row.auto === true ? <span className={CHIP}>{t('perm.auto')}</span> : null}
        </span>
      </td>
      <td className={`${CELL} text-ink2`}>{t(row.why)}</td>
    </tr>
  );
}

export function PermissionTable(): ReactElement {
  const { t } = useT();
  const titleId = useId();
  return (
    <section className="flex flex-col gap-3.5 border-[1.5px] border-frame bg-card px-[clamp(16px,2.5vw,24px)] py-[22px]">
      <h2 id={titleId} className="font-display text-[19px] leading-[1.3]">
        {t('perm.title')}
      </h2>
      <div className="overflow-x-auto">
        <table aria-labelledby={titleId} className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                {t('perm.permission')}
              </th>
              <th scope="col" className={HEAD}>
                {t('perm.tab')}
              </th>
              <th scope="col" className={HEAD}>
                {t('perm.access')}
              </th>
              <th scope="col" className={HEAD}>
                {t('perm.why')}
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <Row key={row.why} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
