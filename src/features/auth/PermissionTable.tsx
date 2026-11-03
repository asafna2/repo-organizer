// T2.16, PRD 3.9: the token permissions onboarding asks for. Gate G4 interim default (spike not
// run yet): the broad set, All repositories + Metadata: Read + Contents: Read, until S4 shows
// whether Contents is needed for private repos. Starring write (P3, P6, P7) and Gists (P8) are
// optional and marked so. Permission names and levels are GitHub's own (English) labels.
import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';

interface PermissionRow {
  readonly name: string;
  readonly level: string;
  readonly why: MessageKey;
  readonly optional: boolean;
}

const ROWS: readonly PermissionRow[] = [
  { name: 'Starring', level: 'Read', why: 'perm.starring', optional: false },
  { name: 'Repository access', level: 'All repositories', why: 'perm.repoAccess', optional: false },
  { name: 'Metadata', level: 'Read', why: 'perm.metadata', optional: false },
  // Gate G4 interim default (spike not run yet): Contents: Read stays until S4 decides.
  { name: 'Contents', level: 'Read', why: 'perm.contents', optional: false },
  { name: 'Starring', level: 'Read and write', why: 'perm.starWrite', optional: true },
  { name: 'Gists', level: 'Read and write', why: 'perm.gists', optional: true },
];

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
        <span className="flex flex-col items-start gap-1">
          <bdi dir="ltr" className="font-mono text-[13px]">
            {row.level}
          </bdi>
          {row.optional ? (
            <span className="inline-flex h-[22px] items-center border-[1.5px] border-dashed border-frame px-1.5 text-xs font-bold">
              {t('perm.optional')}
            </span>
          ) : null}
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
