// Round 29 (S18, 2026-12-27): renaming a tag from the head of its view. The field opens on the
// tag's name; a save renames the tag itself (tag-store.ts), so every repository with it follows,
// and the line beside "Rename" says how many changed. A name another live tag has comes back as
// an offer to merge the two, through the undo log as in the settings (tag-actions.ts). A name a
// deleted tag had revives that tag's record, under another id. The library reads a write a moment
// later (tag-write-read.ts): meanwhile the head shows the new name, and once it is read the view
// follows a merge or a revived record to its tag, with the line; a merge's line, with Undo, waits
// for that read, so Undo never comes before the library has the merge. The state lives in the head,
// which stays while the view moves from tag to tag: a line belongs to the tag it is about, and the
// field and the line of one tag go away when the view shows another; a write that ends after that
// leaves the new view alone. One write runs at a time, and one that fails says so. A closed field
// and an undo give the focus back to "Rename"; a tag that goes away under the open field gives it
// to the heading.
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { undoLocal } from '@/features/bulk/bulk-runs';
import { createTagActions } from '@/features/bulk/tag-actions';
import type { BulkOutcome } from '@/features/bulk/UndoStatus';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { uiSyncMeta } from '@/features/dashboard-ui/ui-sync-meta';
import type { RepoView } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { parseTagName } from './tag-normalize';
import { mergeLabel, problemOf, type RenameProblem } from './tag-problem';
import { hasWrite, type TagWrite } from './tag-write-read';

export type { RenameProblem } from './tag-problem';

/** What a save or a merge did. */
export type RenameLine =
  | { readonly kind: 'renamed'; readonly count: number }
  | { readonly kind: 'merged'; readonly outcome: BulkOutcome };

/** The line of the last save or merge, for the tag whose view shows it. */
export type RenameDone = RenameLine & { readonly tagId: string };

export interface TagRename {
  /** The tag the head shows: a renamed one under its new name until the library reads it. */
  readonly tag: Tag | null;
  readonly open: boolean;
  readonly name: string;
  /** Takes the new text; a reason given for the old one goes. */
  readonly setName: (name: string) => void;
  readonly problem: RenameProblem;
  /** The line of the tag shown, or null. */
  readonly done: RenameDone | null;
  readonly toggle: () => void;
  readonly close: () => void;
  readonly save: () => void;
  /** Merges the tag into the one that has the name (the offer of the last save). */
  readonly merge: () => void;
  readonly undo: (entryId: string) => Promise<void>;
}

export interface TagRenameInput {
  /** "Rename": a closed field gives it the focus back. */
  readonly openerRef: RefObject<HTMLButtonElement | null>;
  /** The head's heading: the focus goes there when the tag goes away under the open field. */
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly tagId: string;
  /** The tag as the library has it, or null when it does not exist. */
  readonly found: Tag | null;
  /** How many repositories of the library have it, as the shelf counts them. */
  readonly members: number;
  /** Shows the view of another tag: the one this was merged into, or a revived record. */
  readonly onShowTag?: ((id: string) => void) | undefined;
}

/** A write the library has not read yet; the head shows the tag a rename gave meanwhile. */
interface Unread extends TagWrite {
  readonly renamed: boolean;
  /** A merge's line, with Undo: it shows once the library has read the merge. */
  readonly line: RenameLine | null;
}

const STORAGE: RenameProblem = { kind: 'error', key: 'errors.userData.storage' };

/** How many repositories of the library have the tag, inherited ones too (tagFacets' count). */
export function membersOf(tagId: string, views: readonly RepoView[] | null): number {
  return (views ?? []).filter((view) => view.status !== 'gone' && view.shownTagIds.includes(tagId))
    .length;
}

/** The writes: a rename, an undoable merge and its undo, on the page's stores and stamps. */
function useTagWrites() {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const { db, tags } = stores;
  return useMemo(() => {
    const deps = { meta: uiSyncMeta(db) };
    const actions = createTagActions(db, deps);
    return {
      rename: tags.rename,
      find: tags.findById,
      merge: actions.merge,
      undo: (entryId: string) => undoLocal(db, deps, entryId, t),
    };
  }, [db, tags, t]);
}

type Writes = ReturnType<typeof useTagWrites>;

/** The field's state: open or not, its text and the reason the last save gave; and the focus. */
function useField(
  tag: Tag | null,
  openerRef: RefObject<HTMLButtonElement | null>,
  headingRef: RefObject<HTMLHeadingElement | null>,
) {
  const [open, setOpen] = useState(false);
  const [name, setText] = useState('');
  const [problem, setProblem] = useState<RenameProblem>(null);
  const focusPending = useRef(false);
  const drawn = useRef(false);
  if (open && tag === null) {
    setOpen(false);
  }
  useEffect(() => {
    const lost = drawn.current && tag === null;
    drawn.current = open && tag !== null;
    if (lost && (document.activeElement === null || document.activeElement === document.body)) {
      headingRef.current?.focus();
    }
    if (focusPending.current && openerRef.current !== null) {
      focusPending.current = false;
      openerRef.current.focus();
    }
  });
  const focusOpener = (): void => {
    focusPending.current = true;
  };
  const reset = (): void => {
    setOpen(false);
    setProblem(null);
  };
  const close = (): void => {
    reset();
    focusOpener();
  };
  const toggle = (): void => {
    setText(tag?.name ?? '');
    setProblem(null);
    setOpen(!open);
  };
  const setName = (next: string): void => {
    setText(next);
    setProblem(null);
  };
  return { open, name, setName, problem, setProblem, reset, close, toggle, focusOpener };
}

type Field = ReturnType<typeof useField>;

/** Starts a write unless one runs; `next` gets its end only while the view shows the same tag. */
type Run = <T>(start: () => Promise<T>, next: (result: T) => void) => void;

function useRun(tagId: string, onFail: () => void) {
  const shown = useRef(tagId);
  const busy = useRef(false);
  useLayoutEffect(() => {
    shown.current = tagId;
  });
  const isShown = (id: string): boolean => shown.current === id;
  const run: Run = (start, next) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    void start()
      .then((result) => {
        if (isShown(tagId)) {
          next(result);
        }
      })
      .catch(() => {
        if (isShown(tagId)) {
          onFail();
        }
      })
      .finally(() => {
        busy.current = false;
      });
  };
  return { run, isShown };
}

/** Once the library has read a merge or a revived record, the view goes to the tag it gave. */
function useFollow(move: TagWrite | null, onShowTag: ((id: string) => void) | undefined): void {
  const follow = useEffectEvent((id: string) => {
    onShowTag?.(id);
  });
  // Before the frame is painted, so the head of the tag left never shows without it.
  useLayoutEffect(() => {
    if (move !== null) {
      follow(move.to.id);
    }
  }, [move]);
}

type MergeEnd =
  | { readonly ok: true; readonly line: RenameLine | null }
  | { readonly ok: false; readonly problem: RenameProblem };

/** Whether the tag is gone; a lookup that fails says it is not (the store's reason stands). */
async function isGone(writes: Writes, id: string): Promise<boolean> {
  try {
    return (await writes.find(id)) === null;
  } catch {
    return false;
  }
}

/** A merge, and why it was refused: the tag it was to go into went meanwhile, or the store's. */
async function mergeEnd(writes: Writes, source: Tag, target: Tag): Promise<MergeEnd> {
  const result = await writes.merge(source.id, target.id);
  if (result.success) {
    const { entryId } = result.data;
    const label = mergeLabel(source, target);
    return {
      ok: true,
      line:
        entryId === null ? null : { kind: 'merged', outcome: { kind: 'applied', entryId, label } },
    };
  }
  const gone = result.error.code === 'not-found' && (await isGone(writes, target.id));
  const params = { name: target.name };
  return {
    ok: false,
    problem: gone ? { kind: 'error', key: 'tags.head.mergeGone', params } : problemOf(result.error),
  };
}

/** Ends a write: the library reads it next, the line says it, and the field closes. */
type Settle = (write: Omit<Unread, 'from' | 'line'>, line: RenameLine | null) => void;

interface WriteParts {
  readonly tag: Tag | null;
  readonly members: number;
  readonly field: Field;
  readonly writes: Writes;
  readonly run: Run;
  readonly settle: Settle;
}

/** A save, and the merge a save offered; a refused one gives its reason to the field. */
function writeActions({ tag, members, field, writes, run, settle }: WriteParts) {
  const save = (): void => {
    const parsed = parseTagName(field.name);
    if (tag === null || (parsed.success && parsed.data.name === tag.name)) {
      field.close();
      return;
    }
    run(
      () => writes.rename(tag.id, field.name),
      (result) => {
        if (result.success) {
          settle({ to: result.data, renamed: true }, { kind: 'renamed', count: members });
        } else {
          field.setProblem(problemOf(result.error));
        }
      },
    );
  };
  const merge = (): void => {
    const offer = field.problem;
    if (offer?.kind !== 'merge') {
      return;
    }
    const { source, target } = offer;
    run(
      () => mergeEnd(writes, source, target),
      (end) => {
        if (end.ok) {
          settle({ to: target, renamed: false }, end.line);
        } else {
          field.setProblem(end.problem);
        }
      },
    );
  };
  return { save, merge };
}

/** The tag the head shows: the one a write gave until the library reads it, else the live one. */
function shownTag(input: TagRenameInput, unread: Unread | null, move: TagWrite | null): Tag | null {
  if (move !== null && move.from === input.tagId) {
    return move.to;
  }
  if (unread !== null && unread.renamed && unread.from === input.tagId) {
    return unread.to;
  }
  return input.found;
}

/** The line on the view of another tag: the line of the write the view follows, else none. */
function carried(last: RenameDone | null, tagId: string, move: TagWrite | null): RenameDone | null {
  const follows = last !== null && move?.from === last.tagId && move.to.id === tagId;
  return follows ? { ...last, tagId } : null;
}

export function useTagRename(input: TagRenameInput): TagRename {
  const { tagId } = input;
  const { vocabulary } = useLibraryServices();
  const writes = useTagWrites();
  const [unread, setUnread] = useState<Unread | null>(null);
  const [move, setMove] = useState<TagWrite | null>(null);
  const [done, setDone] = useState<RenameDone | null>(null);
  const [seen, setSeen] = useState(tagId);
  const tag = shownTag(input, unread, move);
  const field = useField(tag, input.openerRef, input.headingRef);
  const { run, isShown } = useRun(tagId, () => {
    field.setProblem(STORAGE);
  });
  if (seen !== tagId) {
    setSeen(tagId);
    field.reset();
    setUnread(null);
    setMove(null);
    setDone((last) => carried(last, tagId, move));
  }
  if (unread !== null && hasWrite(vocabulary, unread)) {
    setUnread(null);
    setMove(unread.to.id === unread.from || input.onShowTag === undefined ? null : unread);
    if (unread.line !== null) {
      setDone({ ...unread.line, tagId: unread.from });
    }
  }
  useFollow(move, input.onShowTag);
  const settle: Settle = (write, line) => {
    setUnread({ ...write, from: tagId, line: write.renamed ? null : line });
    setDone(write.renamed && line !== null ? { ...line, tagId } : null);
    field.close();
  };
  const { save, merge } = writeActions({ tag, members: input.members, field, writes, run, settle });
  const undo = (entryId: string): Promise<void> =>
    writes.undo(entryId).then((outcome) => {
      if (isShown(tagId)) {
        field.focusOpener();
        setDone((last) => (last?.kind === 'merged' ? { ...last, outcome } : last));
      }
    });
  const { open, name, setName, problem, toggle, close } = field;
  return { tag, open, name, setName, problem, done, toggle, close, save, merge, undo };
}
