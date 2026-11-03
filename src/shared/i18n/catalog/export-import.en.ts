// Export and import (FR-05, T3.10-T3.12, T3.21). An import error names the record by
// `{collection}` (one of the `export.collection.*` labels), `{number}` (1-based) and `{id}`,
// never by its content.
import type { MessageCatalog } from '../types';

export const exportImportEn = {
  'errors.export.storage':
    'Your data could not be read in this browser, so no export file was made. Try again.',
  'errors.export.invalidData':
    'Some of the {collection} have an unexpected format, so no export file was made.',
  'errors.import.tooLarge':
    'The file is larger than {max} MB, so it was not imported. Nothing was changed.',
  'errors.import.notJson':
    'The file is not a valid JSON file, so it was not imported. Nothing was changed.',
  'errors.import.notExport':
    'The file is not a Repo Organizer export, so it was not imported. Nothing was changed.',
  'errors.import.malformed':
    'The export file is incomplete or damaged, so it was not imported. Nothing was changed.',
  'errors.import.futureVersion':
    'The file comes from a newer version of the extension (format {version}). Update the extension and try again. Nothing was changed.',
  'errors.import.invalidRecord':
    'The file was not imported: item {number} of the {collection} (id {id}) is not valid. Nothing was changed.',
  'errors.import.forbiddenLink':
    'The file was not imported: link {number} (id {id}) is not an http or https address. Nothing was changed.',
  'errors.import.duplicateRecord':
    'The file was not imported: item {number} of the {collection} (id {id}) appears twice. Nothing was changed.',
  'errors.import.unsupportedContent':
    'The file has {collection}, which this version cannot import yet. Nothing was changed.',
  'errors.import.storage':
    'The import could not be saved in this browser. Nothing was changed. Try again.',
  'errors.import.backupNotFound': 'This import can no longer be undone: its backup is gone.',
  'export.collection.repoRefs': 'repository references',
  'export.collection.tags': 'tags',
  'export.collection.repoTags': 'tags on repositories',
  'export.collection.notes': 'notes',
  'export.collection.followUps': 'follow-up dates',
  'export.collection.folders': 'folders',
  'export.collection.folderItems': 'repositories in folders',
  'export.collection.links': 'links',
  'export.collection.savedRepos': 'saved repositories',
  'export.collection.importBatches': 'owner-page imports',
  'export.title': 'Backup and restore',
  'export.body':
    'Your tags, notes, links and saved repos live only in this browser. Export them to a JSON file, and import a file to restore or merge them.',
  'export.action': 'Export JSON',
  'export.working': 'Exporting…',
  'export.done': 'Exported {file}.',
  'export.last': 'Last export: {when}',
  'export.never': 'No export yet.',
  'export.banner.never':
    'Your tags, notes and links exist only in this browser. Export a backup file.',
  'export.banner.stale': 'You have not exported a backup for 14 days. Export a new file.',
  'export.banner.action': 'Export now',
  'export.banner.more': 'Backup and import',
  'import.file': 'Import a JSON file',
  'import.mode': 'How to import',
  'import.mode.merge': 'Merge with your data',
  'import.mode.replace': 'Replace your data',
  'import.replaceWarning':
    'Replace removes the tags, notes, links and saved repos that the file does not have.',
  'import.preview': 'Before you import',
  'import.preview.from': 'Exported by version {version}.',
  'import.preview.row': '{collection}: {added} new, {updated} updated, {unchanged} unchanged',
  'import.preview.rowRemoved':
    '{collection}: {added} new, {updated} updated, {unchanged} unchanged, {removed} removed',
  'import.preview.unknown': {
    one: '1 repository is not in your library yet. It shows after the next sync.',
    other: '{count} repositories are not in your library yet. They show after the next sync.',
  },
  'import.confirm': 'Import',
  'import.cancel': 'Cancel',
  'import.working': 'Importing…',
  'import.done': 'The file was imported. Your data from before the import was backed up.',
  'import.undo': 'Undo the import',
  'import.undoWarning':
    'Undo restores your data as it was before the import. Changes made since then are lost.',
  'import.undone': 'The import was undone.',
  'errors.import.futureStamp':
    'The file was not imported: item {number} of the {collection} (id {id}) is dated more than a day in the future. Check the clock of the device that made it. Nothing was changed.',
  'errors.import.futureExport':
    'The file was not imported: it is dated more than a day in the future. Check the clock of the device that made it. Nothing was changed.',
  'errors.import.tooMany':
    'The file was not imported: it has more than {max} {collection}, more than this extension keeps. Nothing was changed.',
  'export.tooLargeForImport':
    'This export is larger than {max} MB, the most an import reads. Keep it as a backup; it cannot be imported back as it is.',
  'export.privacy':
    'The file includes the names of your private repos and the address of every link, also share links that anyone who has them can open. Keep the file private.',
  'export.lastExportNotSaved':
    'The file was exported, but this browser could not save the time of the export, so the reminder may show again.',
  'export.banner.dismiss': 'Close',
  'errors.import.invalidTree':
    'The file was not imported: folder {number} (id {id}) breaks the folder tree (a loop, more than 4 levels, a missing parent or two subfolders with one name). Nothing was changed.',
  'import.preview.treeRepairs': {
    one: '1 folder will be moved or renamed to keep the folder tree valid.',
    other: '{count} folders will be moved or renamed to keep the folder tree valid.',
  },
  'import.preview.crowdedLinks': {
    one: '1 repository or folder will have more than {max} links. Adding a link there is refused until some are removed.',
    other:
      '{count} repositories or folders will have more than {max} links. Adding a link there is refused until some are removed.',
  },
} as const satisfies MessageCatalog;
