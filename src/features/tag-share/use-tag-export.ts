// D66: the state of the export form in the head of a tag's view. When it opens it asks GitHub
// about the tag's repositories (and where their links and notes lead), so the form shows what goes
// in and what stays out; "Check again" asks again. "Download the file" asks once more, right
// before the file is made: when the answer differs from the list shown (a repository made private
// meanwhile), no file is made and the form shows the new list, so the file never holds what the
// person did not see; else the file goes to the downloads and the form closes with what it held. A
// check that fails makes no file. An answer that comes after the form closed, or after a newer
// check, is dropped.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import { downloadTextFile } from '@/features/export-import/use-export';
import { orderLinks } from '@/features/links/link-order';
import {
  githubFailure,
  NO_TOKEN,
  STORAGE_FAILURE,
  type ActionFailure,
} from '@/features/saved/star-repo';
import type { RepoView } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { checkRepos, type CheckFailure } from './github-check';
import {
  buildTagFile,
  namesToCheck,
  planTagExport,
  serializeTagFile,
  tagFileName,
  type ExportCandidate,
  type ExportChoice,
  type TagExportPlan,
} from './tag-export-plan';
import { TAG_FILE_LIMITS } from './tag-file-schema';

export type ExportPhase =
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed'; readonly failure: ActionFailure }
  | {
      readonly kind: 'ready';
      readonly plan: TagExportPlan;
      /** The check right before the download gave another list than the one shown. */
      readonly changed?: boolean;
    }
  | { readonly kind: 'saving'; readonly plan: TagExportPlan };

/** What the file held, for the line in the head. */
export interface ExportSaved {
  readonly fileName: string;
  readonly repos: number;
  readonly notes: number;
  readonly links: number;
  readonly privates: number;
  readonly missing: number;
}

export interface TagExportInput {
  readonly tag: Tag;
  /** The repositories of the tag's view. */
  readonly members: readonly RepoView[];
  /** Every repository of the library: the private ones among them are known to this device. */
  readonly views: readonly RepoView[];
  readonly onSaved: (saved: ExportSaved) => void;
}

export interface TagExportDeps {
  readonly download?: (fileName: string, text: string) => void;
  readonly now?: () => Date;
}

export function failureOf(failure: CheckFailure): ActionFailure {
  return failure.kind === 'no-token'
    ? NO_TOKEN
    : githubFailure(failure.error, 'errors.github.http');
}

const TOO_LARGE: ActionFailure = {
  messageKey: 'tagShare.export.tooLarge',
  params: { max: TAG_FILE_LIMITS.bytes / (1024 * 1024), repos: TAG_FILE_LIMITS.repos },
};

async function candidatesOf(
  stores: UserStores,
  members: readonly RepoView[],
): Promise<readonly ExportCandidate[]> {
  const links = await stores.links.listLive();
  return members.map((view) => ({
    id: view.id,
    fullName: view.fullName,
    owned: view.sources.owned,
    note: view.note,
    links: orderLinks(links.filter((link) => link.repoId === view.id)).map(({ url, title }) => ({
      url,
      title,
    })),
  }));
}

function knownPrivate(views: readonly RepoView[]): ReadonlySet<string> {
  return new Set(views.filter((view) => view.isPrivate).map((view) => view.fullName.toLowerCase()));
}

/** The file's text, or null when the import could not take it. */
function fileText(plan: TagExportPlan, tag: Tag, choice: ExportChoice, at: Date): string | null {
  const text = serializeTagFile(buildTagFile(plan, tag, choice, at.toISOString()));
  const bytes = new TextEncoder().encode(text).length;
  return bytes > TAG_FILE_LIMITS.bytes || plan.shared.length > TAG_FILE_LIMITS.repos ? null : text;
}

function savedOf(plan: TagExportPlan, choice: ExportChoice, fileName: string): ExportSaved {
  return {
    fileName,
    repos: plan.shared.length,
    notes: choice.notes ? plan.notes : 0,
    links: choice.links ? plan.links : 0,
    privates: plan.private.length,
    missing: plan.missing.length,
  };
}

function usePlanner(input: TagExportInput) {
  const { stores, github } = useLibraryServices();
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  return useCallback(async (): Promise<Result<TagExportPlan, ActionFailure>> => {
    const { members, views, tag } = latest.current;
    let candidates: readonly ExportCandidate[];
    try {
      candidates = await candidatesOf(stores, members);
    } catch {
      return err(STORAGE_FAILURE);
    }
    const checked = await checkRepos(github.graphql, namesToCheck(candidates, tag.name));
    return checked.success
      ? ok(planTagExport(candidates, checked.data, knownPrivate(views), tag.name))
      : err(failureOf(checked.error));
  }, [stores, github]);
}

/** The check on GitHub: as the form opens, and again on demand; a late answer is dropped. */
function useCheck(input: TagExportInput, setPhase: (phase: ExportPhase) => void) {
  const planner = usePlanner(input);
  const run = useRef(0);
  const check = useCallback(async (): Promise<TagExportPlan | null> => {
    const id = run.current + 1;
    run.current = id;
    const planned = await planner();
    if (run.current !== id) {
      return null;
    }
    setPhase(
      planned.success
        ? { kind: 'ready', plan: planned.data }
        : { kind: 'failed', failure: planned.error },
    );
    return planned.success ? planned.data : null;
  }, [planner, setPhase]);
  useEffect(() => {
    void check();
    return () => {
      run.current += 1;
    };
  }, [check]);
  return check;
}

export function useTagExport(input: TagExportInput, deps: TagExportDeps = {}) {
  const { download = downloadTextFile, now = () => new Date() } = deps;
  const [phase, setPhase] = useState<ExportPhase>({ kind: 'checking' });
  const [choice, setChoice] = useState<ExportChoice>({ notes: true, links: true });
  const check = useCheck(input, setPhase);
  const recheck = useCallback(() => {
    setPhase({ kind: 'checking' });
    void check();
  }, [check]);
  const save = useCallback(async () => {
    if (phase.kind !== 'ready' || phase.plan.tagNameHeld) {
      return;
    }
    const shown = phase.plan;
    setPhase({ kind: 'saving', plan: shown });
    const plan = await check();
    if (plan === null) {
      return;
    }
    if (JSON.stringify(plan) !== JSON.stringify(shown)) {
      setPhase({ kind: 'ready', plan, changed: true });
      return;
    }
    if (plan.shared.length === 0) {
      return;
    }
    const { tag, onSaved } = input;
    const text = fileText(plan, tag, choice, now());
    if (text === null) {
      setPhase({ kind: 'failed', failure: TOO_LARGE });
      return;
    }
    const fileName = tagFileName(tag.name);
    download(fileName, text);
    onSaved(savedOf(plan, choice, fileName));
  }, [phase, check, input, choice, now, download]);
  return { phase, choice, setChoice, recheck, save };
}
