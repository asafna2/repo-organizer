// Where a capture goes (T7.17, FR-17, FR-18, Capture.dc.html): repositories of the library, found
// by name (capture-targets.ts), and folders at any level through the folder tree picker. Several
// of each may be picked. A picked repository that the search no longer shows stays listed apart,
// so it can still be taken out.
import { useId, useMemo, type ReactElement } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import { FolderTreePicker, NoFolders } from '@/features/folders/FolderTreePicker';
import type { RepoView } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { SearchIcon } from '@/shared/ui/icons';
import { rankLibrary, repoOptionsFrom } from './capture-targets';

export interface CaptureTargetsProps {
  readonly library: readonly RepoView[];
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly pickedRepos: ReadonlySet<number>;
  readonly onToggleRepo: (id: number, picked: boolean) => void;
  readonly pickedFolders: readonly string[];
  readonly onToggleFolder: (id: string, picked: boolean) => void;
}

const SUBHEAD = 'pt-2.5 pb-1 text-[12.5px] font-extrabold tracking-[0.08em] text-ink3';

function RepoChoice(props: {
  readonly repo: RepoView;
  readonly picked: boolean;
  readonly onToggle: (id: number, picked: boolean) => void;
}): ReactElement {
  const { repo, picked } = props;
  const owner = repo.fullName.slice(0, repo.fullName.length - repo.name.length);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 border-t border-line px-2">
      <input
        type="checkbox"
        aria-label={repo.fullName}
        checked={picked}
        onChange={(event) => {
          props.onToggle(repo.id, event.target.checked);
        }}
        className="size-[18px] flex-none accent-current"
      />
      <bdi dir="ltr" className="min-w-0 flex-auto truncate font-mono text-[13px] rtl:text-end">
        <span className="text-ink2">{owner}</span>
        <span className={picked ? 'font-bold' : undefined}>{repo.name}</span>
      </bdi>
    </label>
  );
}

function RepoGroup(props: {
  readonly headingKey: MessageKey;
  readonly repos: readonly RepoView[];
  readonly picked: ReadonlySet<number>;
  readonly onToggle: (id: number, picked: boolean) => void;
}): ReactElement | null {
  const { t } = useT();
  const id = useId();
  if (props.repos.length === 0) {
    return null;
  }
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col">
      <span id={id} className={SUBHEAD}>
        {t(props.headingKey)}
      </span>
      {props.repos.map((repo) => (
        <RepoChoice
          key={repo.id}
          repo={repo}
          picked={props.picked.has(repo.id)}
          onToggle={props.onToggle}
        />
      ))}
    </div>
  );
}

function SearchField(props: { readonly value: string; readonly onChange: (v: string) => void }) {
  const { t } = useT();
  const id = useId();
  return (
    <div className="relative flex items-center">
      <label htmlFor={id} className="sr-only">
        {t('capture.search')}
      </label>
      <SearchIcon className="pointer-events-none absolute start-3 size-[17px]" />
      <input
        id={id}
        type="search"
        value={props.value}
        placeholder={t('capture.search')}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className="min-h-11 w-full appearance-none border-2 border-frame bg-card ps-10 pe-3 text-[14.5px] text-ink"
      />
    </div>
  );
}

function FolderChoices(props: Pick<CaptureTargetsProps, 'pickedFolders' | 'onToggleFolder'>) {
  const { t } = useT();
  const { tree } = useFolderInfo();
  return (
    <div className="flex flex-col gap-1.5">
      <span className={SUBHEAD}>{t('capture.folders')}</span>
      {tree.roots.length === 0 ? (
        <NoFolders />
      ) : (
        <FolderTreePicker
          label={t('capture.folders')}
          checked={props.pickedFolders}
          onToggle={props.onToggleFolder}
        />
      )}
    </div>
  );
}

export function CaptureTargets(props: CaptureTargetsProps): ReactElement {
  const { t } = useT();
  // UI review L11: ranked once per library, so a keystroke only filters.
  const ranked = useMemo(() => rankLibrary(props.library), [props.library]);
  const shown = repoOptionsFrom(ranked, props.query);
  const shownIds = new Set(shown.map((repo) => repo.id));
  const hiddenPicks = props.library.filter(
    (repo) => props.pickedRepos.has(repo.id) && !shownIds.has(repo.id),
  );
  const searching = props.query.trim() !== '';
  return (
    <div className="flex flex-col gap-2">
      <SearchField value={props.query} onChange={props.onQueryChange} />
      <RepoGroup
        headingKey={searching ? 'capture.repos' : 'capture.reposRecent'}
        repos={shown}
        picked={props.pickedRepos}
        onToggle={props.onToggleRepo}
      />
      {searching && shown.length === 0 ? (
        <p className="px-2 py-2.5 text-[13px] text-ink2">{t('capture.noMatch')}</p>
      ) : null}
      <RepoGroup
        headingKey="capture.reposPicked"
        repos={hiddenPicks}
        picked={props.pickedRepos}
        onToggle={props.onToggleRepo}
      />
      <FolderChoices pickedFolders={props.pickedFolders} onToggleFolder={props.onToggleFolder} />
    </div>
  );
}
