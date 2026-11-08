// Try-out 2026-11-08, round 2 (#13): the note of a folder, a summary of a few paragraphs, in a
// "Note" box on the folder page under its name and its actions. It is the repository note's
// field (NoteField): saved a moment after the typing stops and when the field loses the focus,
// with the hint before any typing, "Saving…" meanwhile and the time of each save. The note is the
// folder's `description`, read live from the folder store and written with `setDescription`
// (code review L3: as typed, like a repository's note; blank means no note). Its limit is a
// repository note's (folder-schema.ts).
import { useMemo, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { NoteField } from '@/features/notes/NoteEditor';
import type { NoteDraftStore } from '@/features/notes/use-note-draft';
import type { Folder } from '@/shared/db/types';
import { err, ok } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { FolderStore } from './folder-store';

export interface FolderNoteProps {
  readonly folderId: string;
  /** How long after the last change the note is saved; the repository note's by default. */
  readonly delayMs?: number;
  readonly clock?: Clock;
}

function noteOf(folder: Folder) {
  return { body: folder.description ?? '', updatedAt: folder.updatedAt };
}

/** The folder store as the note field's store: the description is the note. */
export function folderNoteStore(
  folders: Pick<FolderStore, 'findById' | 'setDescription'>,
): NoteDraftStore<string> {
  return {
    get: async (id) => {
      const folder = await folders.findById(id);
      return folder === null ? null : noteOf(folder);
    },
    save: async (id, body) => {
      const saved = await folders.setDescription(id, body);
      return saved.success ? ok(noteOf(saved.data)) : err(saved.error);
    },
  };
}

export function FolderNote({ folderId, ...timing }: FolderNoteProps): ReactElement {
  const { stores } = useLibraryServices();
  const store = useMemo(() => folderNoteStore(stores.folders), [stores.folders]);
  return (
    <NoteField
      key={folderId}
      noteKey={folderId}
      store={store}
      placeholderKey="folders.note.placeholder"
      {...timing}
    />
  );
}
