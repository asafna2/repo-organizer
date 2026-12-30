// D66: the state of "Import a tag". A chosen file is read and checked (tag-file-read.ts), its
// repositories are looked up on GitHub (only one that exists comes in), and the preview shows
// what happens to each (tag-import-plan.ts), with the tag's name in a field the person may change.
// "Import" writes it all (tag-import-apply.ts), puts the line with Undo in the head of the tag,
// and shows the tag. A file chosen while another is being read wins; Cancel drops what is pending
// and gives the focus back to "Import a tag". While the import writes, nothing can cancel it or
// start another (code review, 2026-12-30).
import { useCallback, useRef, useState } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { STORAGE_FAILURE, type ActionFailure } from '@/features/saved/star-repo';
import { normalizeTagName, parseTagName, type TagNameIssue } from '@/features/tags/tag-normalize';
import type { Tag } from '@/shared/db/types';
import { checkRepos } from './github-check';
import { setHeadLine } from './head-lines';
import { applyTagImport } from './tag-import-apply';
import { planTagImport, type TagImportPlan } from './tag-import-plan';
import { readTagFile, type ChosenFile, type TagFileReadIssue } from './tag-file-read';
import type { TagFile } from './tag-file-schema';
import { failureOf } from './use-tag-export';

export type ImportFailure =
  | { readonly kind: 'file'; readonly issue: TagFileReadIssue }
  | { readonly kind: 'github'; readonly failure: ActionFailure }
  | { readonly kind: 'write'; readonly failure: ActionFailure };

export interface ImportPreview {
  readonly fileName: string;
  readonly file: TagFile;
  readonly plan: TagImportPlan;
}

export type ImportPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'reading'; readonly fileName: string }
  | { readonly kind: 'failed'; readonly fileName: string; readonly failure: ImportFailure }
  | ({ readonly kind: 'preview' } & ImportPreview)
  | ({ readonly kind: 'importing' } & ImportPreview);

export interface NamedFile extends ChosenFile {
  readonly name: string;
}

async function previewOf(
  services: ReturnType<typeof useLibraryServices>,
  chosen: NamedFile,
): Promise<ImportPhase> {
  const fileName = chosen.name;
  const read = await readTagFile(chosen);
  if (!read.success) {
    return { kind: 'failed', fileName, failure: { kind: 'file', issue: read.error } };
  }
  const file = read.data;
  const checked = await checkRepos(
    services.github.graphql,
    file.repos.map((repo) => repo.name),
  );
  if (!checked.success) {
    return {
      kind: 'failed',
      fileName,
      failure: { kind: 'github', failure: failureOf(checked.error) },
    };
  }
  try {
    const plan = await planTagImport(services.stores, file, checked.data);
    return { kind: 'preview', fileName, file, plan };
  } catch {
    return { kind: 'failed', fileName, failure: { kind: 'write', failure: STORAGE_FAILURE } };
  }
}

/** The live tag the name joins, or null. */
function joinedTag(vocabulary: readonly Tag[], name: string): Tag | null {
  const key = normalizeTagName(name);
  return vocabulary.find((tag) => tag.normalized === key) ?? null;
}

/** Imports the preview under `name`; the head of the tag gets the line with Undo. */
async function importPreview(
  services: ReturnType<typeof useLibraryServices>,
  preview: ImportPreview,
  name: string,
): Promise<{ readonly phase: ImportPhase; readonly tagId: string | null }> {
  const color = preview.file.tag.color ?? null;
  const done = await applyTagImport(services.stores, { name, color, items: preview.plan.items });
  if (!done.success) {
    const failure: ImportFailure = { kind: 'write', failure: done.error };
    return { phase: { kind: 'failed', fileName: preview.fileName, failure }, tagId: null };
  }
  const { tag, record, repos } = done.data;
  const counts = {
    repos,
    fresh: record.saved.length,
    notes: record.notes.length,
    links: record.links.length,
  };
  setHeadLine(tag.id, { kind: 'imported', tagName: tag.name, ...counts, record, undo: 'none' });
  return { phase: { kind: 'idle' }, tagId: tag.id };
}

export function useTagImport(onImported: (tagId: string) => void) {
  const services = useLibraryServices();
  const [phase, setPhase] = useState<ImportPhase>({ kind: 'idle' });
  const [name, setName] = useState('');
  const run = useRef(0);
  const button = useRef<HTMLButtonElement | null>(null);
  /** Attaches "Import a tag" (a callback ref): it takes the focus back on Cancel. */
  const attachButton = useCallback((element: HTMLButtonElement | null) => {
    button.current = element;
  }, []);
  const choose = useCallback(
    async (chosen: NamedFile) => {
      const id = run.current + 1;
      run.current = id;
      setPhase({ kind: 'reading', fileName: chosen.name });
      const next = await previewOf(services, chosen);
      if (run.current === id) {
        setName(next.kind === 'preview' ? next.file.tag.name : '');
        setPhase(next);
      }
    },
    [services],
  );
  const cancel = useCallback(() => {
    run.current += 1;
    setPhase({ kind: 'idle' });
    button.current?.focus();
  }, []);
  const parsed = parseTagName(name);
  const confirm = useCallback(async () => {
    if (phase.kind === 'preview' && parsed.success) {
      const id = run.current;
      setPhase({ ...phase, kind: 'importing' });
      const next = await importPreview(services, phase, parsed.data.name);
      if (run.current !== id) {
        return;
      }
      setPhase(next.phase);
      if (next.tagId !== null) {
        onImported(next.tagId);
      }
    }
  }, [phase, parsed, services, onImported]);
  const nameIssue: TagNameIssue | null = parsed.success ? null : parsed.error;
  const joins = parsed.success ? joinedTag(services.vocabulary, name) : null;
  return { phase, name, setName, nameIssue, joins, choose, cancel, confirm, attachButton };
}

export type TagImporter = ReturnType<typeof useTagImport>;
