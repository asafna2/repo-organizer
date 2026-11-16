// The user's feedback (2026-11-12): the quiet line under "This repo is already in your library",
// with the folders and the tags of the repository (repo-summary.ts). It keeps to one line and is
// cut at its end; its title tooltip says it all. Each name is isolated (<bdi>), so a Latin name in
// a Hebrew line, or the other way round, keeps its place; the separators come from Intl.ListFormat
// in the page's language. A thin rule divides the folders from the tags.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { SUMMARY_LIST, summaryTitle, type RepoSummary } from './repo-summary';

/** The names as a list, each one isolated. */
function Names({ names }: { readonly names: readonly string[] }): ReactElement {
  const { locale } = useT();
  const parts = new Intl.ListFormat(locale, SUMMARY_LIST).formatToParts(names);
  return (
    <>
      {parts.map((part, index) =>
        part.type === 'element' ? <bdi key={index}>{part.value}</bdi> : part.value,
      )}
    </>
  );
}

function Part(props: {
  readonly label: string;
  readonly names: readonly string[];
  readonly divided: boolean;
}): ReactElement {
  return (
    <span className={props.divided ? 'ms-1 border-s border-line ps-2' : undefined}>
      <span>{props.label}</span> <Names names={props.names} />
    </span>
  );
}

export function RepoSummaryLine({ summary }: { readonly summary: RepoSummary }): ReactElement {
  const { t, locale } = useT();
  const { folders, tags } = summary;
  const title = summaryTitle(summary, t, locale);
  return (
    <p title={title} className="truncate text-[12.5px] text-ink2">
      {folders.length === 0 ? null : (
        <Part
          label={t('popup.repo.summaryFolders', { count: folders.length })}
          names={folders}
          divided={false}
        />
      )}
      {folders.length === 0 || tags.length === 0 ? null : ' '}
      {tags.length === 0 ? null : (
        <Part
          label={t('popup.repo.summaryTags', { count: tags.length })}
          names={tags}
          divided={folders.length > 0}
        />
      )}
    </p>
  );
}
