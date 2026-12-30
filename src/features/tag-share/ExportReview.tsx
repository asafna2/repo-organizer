// D66, after the code and security review (2026-12-30): what the file of a tag will hold, to read
// before the download. GitHub cannot tell whether a name written on another site belongs to a
// private repository of an organization, so the notes and the links that go in are listed here,
// as they will be in the file (with the choices made above), closed until the person opens them.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { ExportChoice, TagExportPlan } from './tag-export-plan';

/** How much of a note the list shows: enough to recognize it. */
const NOTE_SHOWN = 280;

function excerpt(note: string): string {
  const chars = Array.from(note);
  return chars.length <= NOTE_SHOWN ? note : `${chars.slice(0, NOTE_SHOWN).join('')}…`;
}

export function ExportReview(props: {
  readonly plan: TagExportPlan;
  readonly choice: ExportChoice;
}): ReactElement | null {
  const { t } = useT();
  const { choice } = props;
  const rows = props.plan.shared
    .map((repo) => ({
      name: repo.fullName,
      note: choice.notes ? repo.note : null,
      links: choice.links ? repo.links : [],
    }))
    .filter((row) => row.note !== null || row.links.length > 0);
  if (rows.length === 0) {
    return null;
  }
  return (
    <details className="w-full text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold">
        {t('tagShare.export.review')}
      </summary>
      <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto border-s-2 border-line ps-3">
        {rows.map((row) => (
          <li key={row.name} className="flex flex-col gap-1">
            <bdi className="font-bold">{row.name}</bdi>
            {row.note === null ? null : (
              <p dir="auto" className="whitespace-pre-wrap text-ink2 [overflow-wrap:anywhere]">
                {excerpt(row.note)}
              </p>
            )}
            {row.links.map((link) => (
              <span key={link.url} dir="ltr" className="text-ink2 [overflow-wrap:anywhere]">
                {link.title === '' ? link.url : `${link.title}: ${link.url}`}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}
