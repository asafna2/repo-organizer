// D66: "Import" writes what the preview showed (tag-import-plan.ts), through the stores, so every
// write has its SyncMeta and the Gist sync carries it like a change by hand. The tag is the live
// tag of that name when there is one (its repositories join it), else a new tag with the file's
// color (a deleted tag of that name comes back, as the stores do). Each repository is saved when
// it is not in the library, then gets the tag, the note and the links; the note and the links are
// planned again from what the library holds at that moment. What the import did is kept in a
// record, so "Undo" takes back exactly that, and a write or a read that fails midway takes back
// what came before it. Undo never takes back more than the import did (code and security review,
// 2026-12-30): a note changed after the import stays as it is, and a tag the import made stays
// when other repositories have it by then (tagged by hand, or a tag merged into it).
import type { ActionFailure } from '@/features/saved/star-repo';
import { writeSavedRow } from '@/features/saved/save-by-name';
import type { Tag } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { planLinks, planNote, type ImportItem, type ImportStores } from './tag-import-plan';

export interface NoteChange {
  readonly repoId: number;
  /** The body before the import, or null when there was no note. */
  readonly before: string | null;
  /** The body the import wrote: Undo restores `before` only while the note still has it. */
  readonly after: string;
}

/** What one import did: what its undo takes back. */
export interface ImportRecord {
  readonly tagId: string;
  /** The import made the tag (or brought a deleted one back). */
  readonly createdTag: boolean;
  /** Repositories the import saved in the extension. */
  readonly saved: readonly number[];
  /** Repositories that got the tag from the import. */
  readonly tagged: readonly number[];
  readonly notes: readonly NoteChange[];
  /** Ids of the links the import added. */
  readonly links: readonly string[];
}

export interface ImportDone {
  readonly tag: Tag;
  readonly record: ImportRecord;
  /** Repositories imported, and how many of them are new in the library. */
  readonly repos: number;
}

const STORAGE: ActionFailure = { messageKey: 'errors.userData.storage' };

async function tagNamed(
  stores: ImportStores,
  name: string,
  color: Tag['color'],
): Promise<Result<{ readonly tag: Tag; readonly created: boolean }, ActionFailure>> {
  const existing = await stores.tags.findByName(name);
  if (existing !== null) {
    return ok({ tag: existing, created: false });
  }
  const made = await stores.tags.create(name, color);
  if (made.success) {
    return ok({ tag: made.data, created: true });
  }
  return made.error.code === 'exists'
    ? ok({ tag: made.error.existing, created: false })
    : err({ messageKey: made.error.messageKey });
}

interface Step {
  readonly record: ImportRecord;
  readonly failure: ActionFailure | null;
}

async function saveFresh(
  stores: ImportStores,
  item: ImportItem,
  record: ImportRecord,
): Promise<Step> {
  const { repo } = item;
  const before = await stores.saved.get(repo.id);
  const saved = await stores.saved.save({
    repoId: repo.id,
    nodeId: repo.nodeId,
    fullName: repo.fullName,
  });
  if (!saved.success) {
    // Starred or owned meanwhile: it is in the library, nothing to save.
    const failure =
      saved.error.code === 'already-sourced' ? null : { messageKey: saved.error.messageKey };
    return { record, failure };
  }
  const next = before === null ? { ...record, saved: [...record.saved, repo.id] } : record;
  try {
    await writeSavedRow(stores.db, repo);
    return { record: next, failure: null };
  } catch {
    return { record: next, failure: STORAGE };
  }
}

async function tagRepo(stores: ImportStores, repoId: number, record: ImportRecord): Promise<Step> {
  const current = await stores.repoTags.listByRepo(repoId);
  if (current.some((each) => each.tagId === record.tagId)) {
    return { record, failure: null };
  }
  const added = await stores.repoTags.add(repoId, record.tagId, 'manual');
  return added.success
    ? { record: { ...record, tagged: [...record.tagged, repoId] }, failure: null }
    : { record, failure: { messageKey: added.error.messageKey } };
}

async function noteRepo(
  stores: ImportStores,
  item: ImportItem,
  record: ImportRecord,
): Promise<Step> {
  const repoId = item.repo.id;
  const existing = await stores.notes.get(repoId);
  const plan = planNote(existing?.body ?? null, item.note);
  if (plan.body === null) {
    return { record, failure: null };
  }
  const saved = await stores.notes.save(repoId, plan.body);
  if (!saved.success) {
    return { record, failure: { messageKey: saved.error.messageKey } };
  }
  const after = saved.data?.body ?? plan.body;
  const note: NoteChange = { repoId, before: existing?.body ?? null, after };
  return { record: { ...record, notes: [...record.notes, note] }, failure: null };
}

async function linkRepo(
  stores: ImportStores,
  item: ImportItem,
  record: ImportRecord,
): Promise<Step> {
  const owner = { repoId: item.repo.id };
  const existing = await stores.links.listByOwner(owner);
  const plan = planLinks(
    existing.map((link) => link.url),
    item.links,
  );
  let step: Step = { record, failure: null };
  for (const link of plan.add) {
    const added = await stores.links
      .add(owner, { url: link.url, title: link.title })
      .catch(() => err({ code: 'storage', messageKey: STORAGE.messageKey } as const));
    if (added.success) {
      step = {
        record: { ...step.record, links: [...step.record.links, added.data.id] },
        failure: null,
      };
    } else if (added.error.code !== 'duplicate' && added.error.code !== 'limit') {
      return { record: step.record, failure: { messageKey: added.error.messageKey } };
    }
  }
  return step;
}

type Writer = (stores: ImportStores, item: ImportItem, record: ImportRecord) => Promise<Step>;

const WRITERS: readonly Writer[] = [
  (stores, item, record) =>
    item.fresh ? saveFresh(stores, item, record) : Promise.resolve({ record, failure: null }),
  (stores, item, record) => tagRepo(stores, item.repo.id, record),
  noteRepo,
  linkRepo,
];

/**
 * Runs the writes of every item; stops at the first that fails. A write that throws (a read of a
 * closed database) stops it too, with the record of what came before it, so nothing stays half done.
 */
async function writeItems(
  stores: ImportStores,
  items: readonly ImportItem[],
  start: ImportRecord,
): Promise<Step> {
  let step: Step = { record: start, failure: null };
  for (const item of items) {
    for (const write of WRITERS) {
      const { record } = step;
      step = await write(stores, item, record).catch(() => ({ record, failure: STORAGE }));
      if (step.failure !== null) {
        return step;
      }
    }
  }
  return step;
}

/** Imports `items` under the tag `name` (the file's `color` for a new tag). */
export async function applyTagImport(
  stores: ImportStores,
  input: {
    readonly name: string;
    readonly color: Tag['color'];
    readonly items: readonly ImportItem[];
  },
): Promise<Result<ImportDone, ActionFailure>> {
  try {
    const named = await tagNamed(stores, input.name, input.color);
    if (!named.success) {
      return named;
    }
    const start: ImportRecord = {
      tagId: named.data.tag.id,
      createdTag: named.data.created,
      saved: [],
      tagged: [],
      notes: [],
      links: [],
    };
    const step = await writeItems(stores, input.items, start);
    if (step.failure !== null) {
      await undoTagImport(stores, step.record);
      return err(step.failure);
    }
    return ok({ tag: named.data.tag, record: step.record, repos: input.items.length });
  } catch {
    return err(STORAGE);
  }
}

/** What Undo did: writes that failed, notes left as they were changed, a tag that stays. */
export interface UndoOutcome {
  readonly failed: number;
  readonly keptNotes: number;
  readonly tagKept: boolean;
}

type Outcome = 'done' | 'failed' | 'kept';

/** A write that is done, or that found nothing left to take back. */
function outcomeOf(result: Result<unknown, { readonly code: string }>): Outcome {
  return result.success || result.error.code === 'not-found' ? 'done' : 'failed';
}

async function undoNote(stores: ImportStores, note: NoteChange): Promise<Outcome> {
  const current = await stores.notes.get(note.repoId);
  if ((current?.body ?? null) !== note.after) {
    return 'kept';
  }
  return outcomeOf(await stores.notes.save(note.repoId, note.before ?? ''));
}

/** Deletes the tag the import made, unless other repositories have it by now. */
async function undoTag(stores: ImportStores, tagId: string): Promise<Outcome> {
  const live = await stores.repoTags.listLive();
  if (live.some((each) => each.tagId === tagId)) {
    return 'kept';
  }
  return outcomeOf(await stores.tags.remove(tagId));
}

/** Takes back what the import in `record` did, and no more. */
export async function undoTagImport(
  stores: ImportStores,
  record: ImportRecord,
): Promise<UndoOutcome> {
  const notes = record.notes.map((note) => () => undoNote(stores, note));
  const writes: readonly (() => Promise<Outcome>)[] = [
    ...record.links.map((id) => async () => outcomeOf(await stores.links.remove(id))),
    ...notes,
    ...record.tagged.map(
      (repoId) => async () => outcomeOf(await stores.repoTags.remove(repoId, record.tagId)),
    ),
    ...record.saved.map((repoId) => async () => outcomeOf(await stores.saved.remove(repoId))),
  ];
  let outcomes: readonly Outcome[] = [];
  for (const write of writes) {
    outcomes = [...outcomes, await write().catch((): Outcome => 'failed')];
  }
  const tag: Outcome = record.createdTag
    ? await undoTag(stores, record.tagId).catch((): Outcome => 'failed')
    : 'done';
  const count = (outcome: Outcome) => outcomes.filter((each) => each === outcome).length;
  return {
    failed: count('failed') + (tag === 'failed' ? 1 : 0),
    keptNotes: count('kept'),
    tagKept: tag === 'kept',
  };
}
